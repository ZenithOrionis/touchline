import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { loadVisibleFeedPost } from "@/lib/feed-posts";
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

    const { id: postId } = await context.params;
    const post = await loadVisibleFeedPost(postId);
    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    const existing = await prisma.postLike.findUnique({
      where: { postId_userId: { postId, userId: user.id } },
      select: { id: true },
    });

    let liked = false;
    if (existing) {
      await prisma.postLike.delete({ where: { id: existing.id } });
    } else {
      try {
        await prisma.postLike.create({ data: { postId, userId: user.id } });
        liked = true;
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          liked = true;
        } else {
          throw err;
        }
      }
    }

    const likeCount = await prisma.postLike.count({ where: { postId } });
    return NextResponse.json({ liked, likeCount });
  } catch (err) {
    console.error("Toggle post like error:", err);
    return NextResponse.json({ error: "Failed to update like" }, { status: 500 });
  }
}
