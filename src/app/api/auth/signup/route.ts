import { NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSessionToken,
  isHttpsRequest,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { signupSchema } from "@/lib/validation";
import { createTouchlineAccount } from "@/lib/signup-service";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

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

    const result = await createTouchlineAccount(parsed.data);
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
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Failed to create account" }, { status: 500 });
  }
}
