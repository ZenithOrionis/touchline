import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resendOtpSchema } from "@/lib/validation";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  generateOtpCode,
  hashOtpCode,
  maskEmailAddress,
  OTP_MAX_RESENDS,
  OTP_RESEND_COOLDOWN_MS,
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
    const ipLimit = await consumeRateLimit({
      key: `auth:resend-otp:ip:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        ipLimit.retryAfterSeconds,
        "Too many resend requests. Please wait before requesting another code."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = resendOtpSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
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

    const pending = await prisma.pendingSignupVerification.findUnique({
      where: { id: parsed.data.challengeId },
    });

    if (!pending || pending.consumedAt) {
      return NextResponse.json(
        { error: "Verification session not found or already completed." },
        { status: 404 }
      );
    }

    const elapsedMs = Date.now() - pending.lastSentAt.getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000
      );
      return rateLimitResponse(
        retryAfterSeconds,
        `Please wait ${retryAfterSeconds}s before requesting another verification code.`
      );
    }

    if (pending.resendCount >= OTP_MAX_RESENDS) {
      return NextResponse.json(
        {
          error:
            "Maximum resend limit reached for this session. Please restart sign-up.",
        },
        { status: 429 }
      );
    }

    const otp = generateOtpCode();
    const otpHash = hashOtpCode(pending.email, pending.id, otp);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await prisma.pendingSignupVerification.update({
      where: { id: pending.id },
      data: {
        otpHash,
        expiresAt,
        attempts: 0,
        resendCount: { increment: 1 },
        lastSentAt: new Date(),
      },
    });

    try {
      const emailPayload = buildVerificationOtpEmail({
        recipientName: pending.displayName,
        role: pending.role,
        otp,
        expiresMinutes: Math.round(OTP_TTL_MS / 60_000),
      });
      await sendMail({
        to: pending.email,
        ...emailPayload,
      });
    } catch (mailErr) {
      console.error("Resend OTP email delivery failed:", mailErr);
      return NextResponse.json(
        { error: "Could not send verification email. Please try again shortly." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      emailMasked: maskEmailAddress(pending.email),
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  } catch (err) {
    console.error("Resend OTP error:", err);
    return NextResponse.json({ error: "Failed to resend verification code" }, { status: 500 });
  }
}
