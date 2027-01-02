import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages } from "@/lib/permissions";
import { getStarredMessagesForUser } from "@/lib/direct-messages";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const perm = canAccessDirectMessages(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const starred = await getStarredMessagesForUser(user.id);
    return NextResponse.json(
      { starred },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Load starred messages error:", err);
    return NextResponse.json(
      { error: "Failed to load starred messages" },
      { status: 500 }
    );
  }
}
