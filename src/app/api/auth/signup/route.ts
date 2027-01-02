import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { signupSchema } from "@/lib/validation";
import { validateSignupEligibility } from "@/lib/signup-service";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  generateOtpCode,
  hashOtpCode,
  maskEmailAddress,
  OTP_TTL_MS,
} from "@/lib/otp";
import {
  buildVerificationOtpEmail,
  isMailerConfigured,
  sendMail,
} from "@/lib/mailer";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = await consumeRateLimit({
      key: `auth:signup:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many sign-up attempts from this network. Please wait before trying again."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = signupSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const emailLimit = await consumeRateLimit({
      key: `auth:signup:email:${parsed.data.email}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return rateLimitResponse(
        emailLimit.retryAfterSeconds,
        "Too many verification emails requested for this address. Please wait before trying again."
      );
    }

    const eligibility = await validateSignupEligibility({
      email: parsed.data.email,
      role: parsed.data.role,
      dateOfBirth: parsed.data.dateOfBirth,
    });
    if (!eligibility.ok) {
      return NextResponse.json({ error: eligibility.error }, { status: eligibility.status });
    }

    if (!isMailerConfigured()) {
      return NextResponse.json(
        {
          error:
            "Mail server is not configured yet (SMTP_HOST, SMTP_USER, and SMTP_PASS are required).",
        },
        { status: 503 }
      );
    }

    const challengeId = `otp_${crypto.randomBytes(12).toString("hex")}`;
    const otp = generateOtpCode();
    const otpHash = hashOtpCode(parsed.data.email, challengeId, otp);
    const passwordHash = hashPassword(parsed.data.password);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.pendingSignupVerification.deleteMany({
        where: { email: parsed.data.email },
      });
      await tx.pendingSignupVerification.create({
        data: {
          id: challengeId,
          email: parsed.data.email,
          passwordHash,
          role: parsed.data.role,
          dateOfBirth: eligibility.dob,
          displayName: parsed.data.displayName,
          region: parsed.data.region ?? null,
          footballCategory: parsed.data.footballCategory ?? null,
          primaryPosition: parsed.data.primaryPosition ?? null,
          clubName: parsed.data.clubName ?? null,
          clubLeague: parsed.data.clubLeague ?? null,
          clubLevel: parsed.data.clubLevel ?? null,
          clubLocation: parsed.data.clubLocation ?? null,
          clubDescription: parsed.data.clubDescription ?? null,
          otpHash,
          expiresAt,
          attempts: 0,
          resendCount: 0,
          lastSentAt: new Date(),
        },
      });
    });

    try {
      const emailPayload = buildVerificationOtpEmail({
        recipientName: parsed.data.displayName,
        role: parsed.data.role,
        otp,
        expiresMinutes: Math.round(OTP_TTL_MS / 60_000),
      });
      await sendMail({
        to: parsed.data.email,
        ...emailPayload,
      });
    } catch (mailErr) {
      console.error("Verification email delivery failed:", mailErr);
      await prisma.pendingSignupVerification
        .deleteMany({ where: { id: challengeId } })
        .catch(() => {});
      return NextResponse.json(
        {
          error:
            "Could not deliver the verification OTP email. Please verify your email address and try again.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        verificationRequired: true,
        challengeId,
        emailMasked: maskEmailAddress(parsed.data.email),
        role: parsed.data.role,
        expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
        cooldownSeconds: 60,
      },
      { status: 202 }
    );
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Failed to start sign-up verification" }, { status: 500 });
  }
}
