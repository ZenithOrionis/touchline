import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canViewPlayerProfile } from "@/lib/safeguarding";
import { getPlayerFollowConnections } from "@/lib/follow-lists";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const [{ id }, viewer] = await Promise.all([context.params, getCurrentUser()]);

  const profile = await prisma.playerProfile.findUnique({
    where: { id },
    include: {
      user: {
        include: {
          playerLinks: { select: { guardianUserId: true } },
        },
      },
    },
  });

  if (!profile) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
  }

  const target = {
    ...profile,
    user: {
      dateOfBirth: profile.user.dateOfBirth,
      suspended: profile.user.suspended,
    },
    linkedGuardianUserIds: profile.user.playerLinks.map((g) => g.guardianUserId),
  };

  const access = canViewPlayerProfile(viewer, target);
  if (!access.allowed) {
    return NextResponse.json(
      { error: access.reason ?? "Profile unavailable" },
      { status: 403 }
    );
  }

  const connections = await getPlayerFollowConnections(
    profile.id,
    profile.userId,
    viewer
  );

  return NextResponse.json(connections, {
    headers: { "Cache-Control": "no-store" },
  });
}
