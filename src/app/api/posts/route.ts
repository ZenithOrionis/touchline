import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canPublishFeedPost, requireAuthenticated } from "@/lib/permissions";
import { createPostSchema } from "@/lib/validation";
import {
  buildPostInclude,
  fetchFeedPostsForUser,
  serializeFeedPost,
} from "@/lib/feed-posts";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const [follows, posts] = await Promise.all([
      prisma.follow.findMany({
        where: { followerUserId: user.id },
        select: { clubId: true, playerProfileId: true },
      }),
      fetchFeedPostsForUser(user),
    ]);
    const followedClubIds = follows.map((f) => f.clubId).filter((x): x is string => Boolean(x));
    const followedPlayerIds = follows
      .map((f) => f.playerProfileId)
      .filter((x): x is string => Boolean(x));

    return NextResponse.json(
      { posts, followedClubIds, followedPlayerIds },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Load feed error:", err);
    return NextResponse.json({ error: "Failed to load feed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const perm = canPublishFeedPost(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `posts:create:${user.id}:${ip}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(
        rate.retryAfterSeconds,
        "Post limit reached temporarily. Please try again later."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = createPostSchema.safeParse(parsedJson.data);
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
      include: buildPostInclude(user.id),
    });

    const post = serializeFeedPost(created, user);
    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    console.error("Create post error:", err);
    return NextResponse.json({ error: "Failed to publish post" }, { status: 500 });
  }
}
