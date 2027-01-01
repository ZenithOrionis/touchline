import { NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSessionToken,
  isHttpsRequest,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { signupSchema } from "@/lib/validation";
import { createTouchlineAccount } from "@/lib/signup-service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = signupSchema.safeParse(body);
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
