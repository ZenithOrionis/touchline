import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessAdminQueue } from "@/lib/permissions";
import { adminSuspendUserSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  const perm = canAccessAdminQueue(user);
  if (!perm.allowed || !user) {
    return NextResponse.json({ error: perm.reason }, { status: perm.status });
  }

  const { id } = await context.params;
  if (id === user.id) {
    return NextResponse.json(
      { error: "Cannot suspend your own platform admin account" },
      { status: 400 }
    );
  }

  const body = await request.json();
  const parsed = adminSuspendUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid suspension update" },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      suspended: parsed.data.suspended,
      suspendedReason: parsed.data.suspended
        ? parsed.data.suspendedReason || "Suspended by platform administrator"
        : null,
      sessionVersion: { increment: 1 },
    },
  });

  return NextResponse.json({
    user: { id: updated.id, suspended: updated.suspended },
  });
}
