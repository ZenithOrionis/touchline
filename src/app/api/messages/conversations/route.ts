import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages } from "@/lib/permissions";
import { getDmDirectoryForUser } from "@/lib/direct-messages";

export async function GET() {
  const user = await getCurrentUser();
  const perm = canAccessDirectMessages(user);
  if (!perm.allowed || !user) {
    return NextResponse.json({ error: perm.reason }, { status: perm.status });
  }

  const directory = await getDmDirectoryForUser(user);
  return NextResponse.json(directory, {
    headers: { "Cache-Control": "no-store" },
  });
}
