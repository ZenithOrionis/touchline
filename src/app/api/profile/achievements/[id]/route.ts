import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { cleanupOrphanedUpload } from "@/lib/upload-cleanup";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }
    if (user.role !== "PLAYER" || !user.playerProfileId) {
      return NextResponse.json({ error: "Player profile required" }, { status: 403 });
    }

    const { id } = await context.params;
    const item = await prisma.achievement.findUnique({ where: { id } });
    if (!item || item.playerProfileId !== user.playerProfileId) {
      return NextResponse.json({ error: "Achievement not found" }, { status: 404 });
    }

    await prisma.achievement.delete({ where: { id } });
    await cleanupOrphanedUpload(item.imageUrl);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Achievement delete error:", err);
    return NextResponse.json({ error: "Failed to delete achievement" }, { status: 500 });
  }
}
