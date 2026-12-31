import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";

export async function GET() {
  const user = await getCurrentUser();
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ notifications });
}

export async function POST() {
  const user = await getCurrentUser();
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  await prisma.notification.updateMany({
    where: { userId: user.id, read: false },
    data: { read: true },
  });

  return NextResponse.json({ ok: true });
}
