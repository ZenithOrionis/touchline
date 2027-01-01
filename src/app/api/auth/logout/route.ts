import { NextResponse } from "next/server";
import { OAUTH_PENDING_COOKIE, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE_NAME);
  response.cookies.delete(OAUTH_PENDING_COOKIE);
  return response;
}
