import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getClubFollowConnections } from "@/lib/follow-lists";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const [{ slug }, viewer] = await Promise.all([context.params, getCurrentUser()]);

  const club = await prisma.club.findUnique({
    where: { slug },
    select: {
      id: true,
      memberships: { select: { userId: true } },
    },
  });

  if (!club) {
    return NextResponse.json({ error: "Club not found" }, { status: 404 });
  }

  const connections = await getClubFollowConnections(
    club.id,
    club.memberships.map((m) => m.userId),
    viewer
  );

  return NextResponse.json(connections, {
    headers: { "Cache-Control": "no-store" },
  });
}
