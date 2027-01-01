import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canPublishFeedPost, requireAuthenticated } from "@/lib/permissions";
import { createPostSchema } from "@/lib/validation";
import {
  COMMENT_USER_INCLUDE,
  fetchFeedPostsForUser,
  serializeFeedPost,
} from "@/lib/feed-posts";

export async function GET() {
  const user = await getCurrentUser();
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const follows = await prisma.follow.findMany({
    where: { followerUserId: user.id },
    select: { clubId: true, playerProfileId: true },
  });
  const followedClubIds = follows.map((f) => f.clubId).filter((x): x is string => Boolean(x));
  const followedPlayerIds = follows
    .map((f) => f.playerProfileId)
    .filter((x): x is string => Boolean(x));

  const posts = await fetchFeedPostsForUser(user, followedClubIds, followedPlayerIds);
  return NextResponse.json(
    { posts, followedClubIds, followedPlayerIds },
    { headers: { "Cache-Control": "no-store" } }
  );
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

    const created = await prisma.post.create({
      data: {
        authorUserId: user.id,
        clubId,
        playerProfileId,
        body: parsed.data.body,
        imageUrl: parsed.data.imageUrl ?? null,
        videoUrl: parsed.data.videoUrl ?? null,
      },
      include: {
        club: { select: { id: true, name: true, slug: true, crestUrl: true } },
        playerProfile: {
          include: { user: { select: { dateOfBirth: true } } },
        },
        _count: { select: { likes: true, comments: true } },
        likes: { where: { userId: user.id }, select: { id: true } },
        comments: {
          include: COMMENT_USER_INCLUDE,
          orderBy: { createdAt: "asc" },
          take: 25,
        },
      },
    });

    const post = serializeFeedPost(created, user);
    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    console.error("Create post error:", err);
    return NextResponse.json({ error: "Failed to publish post" }, { status: 500 });
  }
}
