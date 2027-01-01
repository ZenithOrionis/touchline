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

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials" },
        { status: 400 }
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
