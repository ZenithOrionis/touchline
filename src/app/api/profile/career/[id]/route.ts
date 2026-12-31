import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";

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
    const entry = await prisma.careerEntry.findUnique({ where: { id } });
    if (!entry || entry.playerProfileId !== user.playerProfileId) {
      return NextResponse.json({ error: "Career entry not found" }, { status: 404 });
    }

    await prisma.careerEntry.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Career delete error:", err);
    return NextResponse.json({ error: "Failed to delete career entry" }, { status: 500 });
  }
}
