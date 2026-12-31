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
    if (user.role !== "CLUB_ADMIN" || user.clubs.length === 0) {
      return NextResponse.json({ error: "Club admin access required" }, { status: 403 });
    }

    const { id } = await context.params;
    const squad = await prisma.squad.findUnique({ where: { id } });
    if (!squad || !user.clubs.some((c) => c.clubId === squad.clubId)) {
      return NextResponse.json({ error: "Squad not found" }, { status: 404 });
    }

    await prisma.squad.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Squad delete error:", err);
    return NextResponse.json({ error: "Failed to delete squad" }, { status: 500 });
  }
}
