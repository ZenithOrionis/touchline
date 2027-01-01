import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSessionToken,
  getPendingOAuthCookie,
  isHttpsRequest,
  OAUTH_PENDING_COOKIE,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { googleOnboardingSchema } from "@/lib/validation";
import { createTouchlineAccount } from "@/lib/signup-service";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = await consumeRateLimit({
      key: `auth:google-complete:ip:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }

    const pending = await getPendingOAuthCookie();
    if (!pending) {
      return NextResponse.json(
        { error: "Your Google sign-in session expired. Please continue with Google again." },
        { status: 401 }
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = googleOnboardingSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const result = await createTouchlineAccount({
      ...parsed.data,
      email: pending.email,
      // Users authenticating via Google receive a random unguessable internal hash
      password: crypto.randomBytes(32).toString("hex"),
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const response = NextResponse.json(
      {
        id: result.id,
        role: result.role,
        isMinor: result.isMinor,
        consentPending: result.consentPending,
      },
      { status: 201 }
    );
    response.cookies.delete(OAUTH_PENDING_COOKIE);
    response.cookies.set(
      SESSION_COOKIE_NAME,
      createSessionToken(result.id, result.sessionVersion),
      buildSessionCookieOptions(isHttpsRequest(request))
    );
    return response;
  } catch (err) {
    console.error("Google onboarding error:", err);
    return NextResponse.json({ error: "Failed to complete sign-up" }, { status: 500 });
  }
}
