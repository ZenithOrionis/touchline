import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canFollowPlayer, requireAuthenticated } from "@/lib/permissions";
import { isPrismaUniqueConstraintError } from "@/lib/http";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const { id: playerProfileId } = await context.params;
    const viewerClubIds = user.clubs.map((c) => c.clubId);
    const profile = await prisma.playerProfile.findUnique({
      where: { id: playerProfileId },
      include: {
        user: { select: { id: true, dateOfBirth: true, suspended: true } },
      },
    });

    if (!profile || profile.user.suspended) {
      return NextResponse.json({ error: "Player not found" }, { status: 404 });
    }

    let followsViewer = false;
    if (profile.consentStatus !== "APPROVED") {
      const directFollow = await prisma.follow.findFirst({
        where: {
          followerUserId: profile.user.id,
          OR: [
            ...(user.playerProfileId
              ? [{ playerProfileId: user.playerProfileId }]
              : []),
            ...(viewerClubIds.length > 0 ? [{ clubId: { in: viewerClubIds } }] : []),
          ],
        },
        select: { id: true },
      });
      followsViewer = Boolean(directFollow);
    }

    const perm = canFollowPlayer(user, {
      userId: profile.user.id,
      suspended: profile.user.suspended,
      dateOfBirth: profile.user.dateOfBirth,
      consentStatus: profile.consentStatus,
      followsViewer,
    });
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const existing = await prisma.follow.findUnique({
      where: {
        followerUserId_playerProfileId: {
          followerUserId: user.id,
          playerProfileId,
        },
      },
      select: { id: true },
    });

    let following = false;
    if (existing) {
      await prisma.follow.delete({ where: { id: existing.id } });
    } else {
      try {
        await prisma.follow.create({
          data: {
            followerUserId: user.id,
            playerProfileId,
          },
        });
        following = true;
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          following = true;
        } else {
          throw err;
        }
      }
    }

    const followerCount = await prisma.follow.count({
      where: { playerProfileId },
    });

    return NextResponse.json({ following, followerCount });
  } catch (err) {
    console.error("Follow player error:", err);
    return NextResponse.json({ error: "Failed to update follow status" }, { status: 500 });
  }
}
