import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { isPrismaUniqueConstraintError } from "@/lib/http";

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const { slug } = await context.params;
    const club = await prisma.club.findUnique({ where: { slug } });
    if (!club) {
      return NextResponse.json({ error: "Club not found" }, { status: 404 });
    }

    const existing = await prisma.follow.findUnique({
      where: {
        followerUserId_clubId: {
          followerUserId: user.id,
          clubId: club.id,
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
            clubId: club.id,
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
      where: { clubId: club.id },
    });

    return NextResponse.json({ following, followerCount });
  } catch (err) {
    console.error("Follow club error:", err);
    return NextResponse.json({ error: "Failed to toggle follow" }, { status: 500 });
  }
}
