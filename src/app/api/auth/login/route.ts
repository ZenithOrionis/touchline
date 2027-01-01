import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  buildSessionCookieOptions,
  createSessionToken,
  isHttpsRequest,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = await consumeRateLimit({
      key: `auth:login:ip:${ip}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        ipLimit.retryAfterSeconds,
        "Too many login attempts. Please wait a few minutes before trying again."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = loginSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials" },
        { status: 400 }
      );
    }

    const acctLimit = await consumeRateLimit({
      key: `auth:login:acct:${ip}:${parsed.data.email}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!acctLimit.allowed) {
      return rateLimitResponse(
        acctLimit.retryAfterSeconds,
        "Too many login attempts for this account. Please try again shortly."
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    if (user.suspended) {
      return NextResponse.json(
        {
          error: user.suspendedReason
            ? `Account suspended: ${user.suspendedReason}`
            : "This account has been suspended by a platform administrator.",
        },
        { status: 403 }
      );
    }

    const token = createSessionToken(user.id, user.sessionVersion);
    const response = NextResponse.json({ id: user.id, role: user.role });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      buildSessionCookieOptions(isHttpsRequest(request))
    );
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
