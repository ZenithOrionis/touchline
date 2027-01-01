import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCommentOnFeedPost, requireAuthenticated } from "@/lib/permissions";
import { createPostCommentSchema } from "@/lib/validation";
import {
  COMMENT_USER_INCLUDE,
  loadVisibleFeedPost,
  serializeComment,
  type FeedCommentItem,
} from "@/lib/feed-posts";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  const auth = requireAuthenticated(user);
  if (!auth.allowed || !user) {
    return NextResponse.json({ error: auth.reason }, { status: auth.status });
  }

  const { id: postId } = await context.params;
  const post = await loadVisibleFeedPost(postId);
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const rows = await prisma.postComment.findMany({
    where: { postId },
    include: COMMENT_USER_INCLUDE,
    orderBy: { createdAt: "asc" },
    take: 50,
  });

  const comments = rows
    .map((c) => serializeComment(c, user))
    .filter((c): c is FeedCommentItem => c !== null);

  return NextResponse.json({ comments });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const perm = canCommentOnFeedPost(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const { id: postId } = await context.params;
    const post = await loadVisibleFeedPost(postId);
    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `posts:comment:${user.id}:${ip}`,
      limit: 30,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = createPostCommentSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid comment" },
        { status: 400 }
      );
    }

    const created = await prisma.postComment.create({
      data: {
        postId,
        userId: user.id,
        body: parsed.data.body,
      },
      include: COMMENT_USER_INCLUDE,
    });

    const comment = serializeComment(created, user);
    const commentCount = await prisma.postComment.count({ where: { postId } });

    return NextResponse.json({ comment, commentCount }, { status: 201 });
  } catch (err) {
    console.error("Create comment error:", err);
    return NextResponse.json({ error: "Failed to add comment" }, { status: 500 });
  }
}
