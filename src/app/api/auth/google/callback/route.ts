import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import {
  buildPendingOAuthCookieOptions,
  buildSessionCookieOptions,
  createPendingOAuthToken,
  createSessionToken,
  isHttpsRequest,
  OAUTH_PENDING_COOKIE,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function safeOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost && process.env.NODE_ENV !== "development") {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const origin = safeOrigin(request);
  const secureCookie = isHttpsRequest(request);
  const code = request.nextUrl.searchParams.get("code");
  const oauthError =
    request.nextUrl.searchParams.get("error_description") ||
    request.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(oauthError)}`
    );
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Missing Google OAuth authorization code.")}`
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Supabase Auth is not configured.")}`
    );
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(exchangeError.message)}`
    );
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.email) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Could not verify Google account email.")}`
    );
  }

  const email = userData.user.email.toLowerCase();
  const displayName =
    (userData.user.user_metadata?.full_name as string | undefined) ||
    (userData.user.user_metadata?.name as string | undefined) ||
    email.split("@")[0] ||
    "Touchline User";

  // Sign out of Supabase Auth cookie once verified so Touchline's session cookie is the single source of truth
  await supabase.auth.signOut();

  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    if (existing.suspended) {
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent(
          existing.suspendedReason
            ? `Account suspended: ${existing.suspendedReason}`
            : "This account has been suspended by a platform administrator."
        )}`
      );
    }

    const destination =
      existing.role === "GUARDIAN"
        ? `${origin}/guardian`
        : existing.role === "PLATFORM_ADMIN"
          ? `${origin}/admin`
          : existing.role === "CLUB_ADMIN"
            ? `${origin}/club/applicants`
            : `${origin}/feed`;

    const response = NextResponse.redirect(destination);
    response.cookies.set(
      SESSION_COOKIE_NAME,
      createSessionToken(existing.id, existing.sessionVersion),
      buildSessionCookieOptions(secureCookie)
    );
    return response;
  }

  // First-time Google sign-in: clear any previous Touchline session and attach pending onboarding cookie on redirect
  const response = NextResponse.redirect(`${origin}/signup/google`);
  response.cookies.delete(SESSION_COOKIE_NAME);
  response.cookies.set(
    OAUTH_PENDING_COOKIE,
    createPendingOAuthToken({ email, name: displayName }),
    buildPendingOAuthCookieOptions(secureCookie)
  );
  return response;
}
