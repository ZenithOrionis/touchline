import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canPublishFeedPost, requireAuthenticated } from "@/lib/permissions";
import { createPostSchema } from "@/lib/validation";
import { isMinor } from "@/lib/age";

export async function GET() {
  const user = await getCurrentUser();
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const follows = await prisma.follow.findMany({
    where: { followerUserId: user.id },
    select: { clubId: true },
  });
  const followedClubIds = follows.map((f) => f.clubId).filter((x): x is string => Boolean(x));

  const posts = await prisma.post.findMany({
    where: {
      OR: [
        ...(followedClubIds.length > 0 ? [{ clubId: { in: followedClubIds } }] : []),
        { playerProfileId: { not: null }, author: { suspended: false } },
      ],
    },
    include: {
      club: { select: { id: true, name: true, slug: true, crestUrl: true } },
      playerProfile: {
        include: { user: { select: { dateOfBirth: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  // Safeguarding: feed only includes club posts and public adult player posts
  const filtered = posts.filter((p) => {
    if (p.clubId) return true;
    if (p.playerProfile) {
      return !isMinor(p.playerProfile.user.dateOfBirth);
    }
    return false;
  });

  return NextResponse.json({ posts: filtered });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const perm = canPublishFeedPost(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const body = await request.json();
    const parsed = createPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid post" },
        { status: 400 }
      );
    }

    const clubId = user.role === "CLUB_ADMIN" ? user.clubs[0]?.clubId ?? null : null;
    const playerProfileId = user.role === "PLAYER" ? user.playerProfileId : null;

    const post = await prisma.post.create({
      data: {
        authorUserId: user.id,
        clubId,
        playerProfileId,
        body: parsed.data.body,
        imageUrl: parsed.data.imageUrl ?? null,
        videoUrl: parsed.data.videoUrl ?? null,
      },
    });

    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    console.error("Create post error:", err);
    return NextResponse.json({ error: "Failed to publish post" }, { status: 500 });
  }
}
