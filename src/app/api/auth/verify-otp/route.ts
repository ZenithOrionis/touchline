import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  buildSessionCookieOptions,
  createSessionToken,
  isHttpsRequest,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { verifyOtpSchema } from "@/lib/validation";
import { createTouchlineAccount } from "@/lib/signup-service";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  maskEmailAddress,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  verifyOtpCodeHash,
} from "@/lib/otp";

export async function GET(request: NextRequest) {
  const challengeId = request.nextUrl.searchParams.get("challengeId")?.trim();
  if (!challengeId) {
    return NextResponse.json({ error: "challengeId is required" }, { status: 400 });
  }

  const pending = await prisma.pendingSignupVerification.findUnique({
    where: { id: challengeId },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      attempts: true,
      lastSentAt: true,
      consumedAt: true,
    },
  });

  if (!pending || pending.consumedAt) {
    return NextResponse.json(
      { error: "Verification session not found or already completed." },
      { status: 404 }
    );
  }

  const now = Date.now();
  const cooldownMs = Math.max(0, OTP_RESEND_COOLDOWN_MS - (now - pending.lastSentAt.getTime()));

  return NextResponse.json({
    challengeId: pending.id,
    emailMasked: maskEmailAddress(pending.email),
    role: pending.role,
    expired: pending.expiresAt.getTime() < now,
    expiresInSeconds: Math.max(0, Math.ceil((pending.expiresAt.getTime() - now) / 1000)),
    cooldownSeconds: Math.ceil(cooldownMs / 1000),
    attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - pending.attempts),
  });
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = await consumeRateLimit({
      key: `auth:verify-otp:ip:${ip}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        ipLimit.retryAfterSeconds,
        "Too many verification attempts. Please wait a few minutes before trying again."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = verifyOtpSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid verification input" },
        { status: 400 }
      );
    }

    const challengeLimit = await consumeRateLimit({
      key: `auth:verify-otp:ch:${parsed.data.challengeId}`,
      limit: 12,
      windowMs: 15 * 60 * 1000,
    });
    if (!challengeLimit.allowed) {
      return rateLimitResponse(
        challengeLimit.retryAfterSeconds,
        "Too many attempts on this code. Please wait or request a new code."
      );
    }

    const pending = await prisma.pendingSignupVerification.findUnique({
      where: { id: parsed.data.challengeId },
    });

    if (!pending || pending.consumedAt) {
      return NextResponse.json(
        { error: "Verification session is invalid or has already been completed." },
        { status: 400 }
      );
    }

    if (pending.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "This verification code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    if (pending.attempts >= OTP_MAX_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "Too many incorrect verification attempts. Please request a new verification code.",
          attemptsRemaining: 0,
        },
        { status: 429 }
      );
    }

    const valid = verifyOtpCodeHash(
      pending.email,
      pending.id,
      parsed.data.otp,
      pending.otpHash
    );

    if (!valid) {
      const updated = await prisma.pendingSignupVerification.update({
        where: { id: pending.id },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      });
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - updated.attempts);
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
              : "Too many incorrect attempts. Please request a new verification code.",
          attemptsRemaining: remaining,
        },
        { status: 400 }
      );
    }

    // Atomically mark consumed so the same OTP can never be redeemed twice
    const claim = await prisma.pendingSignupVerification.updateMany({
      where: { id: pending.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (claim.count !== 1) {
      return NextResponse.json(
        { error: "This verification code has already been used." },
        { status: 409 }
      );
    }

    const result = await createTouchlineAccount({
      email: pending.email,
      passwordHash: pending.passwordHash,
      emailVerifiedAt: new Date(),
      role: pending.role as "PLAYER" | "GUARDIAN" | "CLUB_ADMIN",
      dateOfBirth: pending.dateOfBirth.toISOString(),
      displayName: pending.displayName,
      region: pending.region ?? undefined,
      footballCategory:
        (pending.footballCategory as "MENS" | "WOMENS" | null) ?? undefined,
      primaryPosition: pending.primaryPosition ?? undefined,
      clubName: pending.clubName ?? undefined,
      clubLeague: pending.clubLeague ?? undefined,
      clubLevel: pending.clubLevel ?? undefined,
      clubLocation: pending.clubLocation ?? undefined,
      clubDescription: pending.clubDescription ?? undefined,
    });

    await prisma.pendingSignupVerification
      .deleteMany({ where: { id: pending.id } })
      .catch(() => {});

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const token = createSessionToken(result.id, result.sessionVersion);
    const response = NextResponse.json(
      {
        id: result.id,
        role: result.role,
        isMinor: result.isMinor,
        consentPending: result.consentPending,
      },
      { status: 201 }
    );
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      buildSessionCookieOptions(isHttpsRequest(request))
    );
    return response;
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json({ error: "Failed to verify OTP code" }, { status: 500 });
  }
}
