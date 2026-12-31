import { NextResponse } from "next/server";
import { clearPendingOAuthCookie, clearSessionCookie } from "@/lib/auth";

export async function POST() {
  await clearSessionCookie();
  await clearPendingOAuthCookie();
  return NextResponse.json({ ok: true });
}
