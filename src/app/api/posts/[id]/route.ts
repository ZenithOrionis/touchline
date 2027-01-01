import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  canDeleteFeedPost,
  canEditFeedPost,
  requireAuthenticated,
} from "@/lib/permissions";
import { updatePostSchema } from "@/lib/validation";
import { buildPostInclude, serializeFeedPost } from "@/lib/feed-posts";
import { cleanupOrphanedUpload } from "@/lib/upload-cleanup";
import { parseJsonBody } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const { id: postId } = await context.params;
    const existing = await prisma.post.findUnique({
      where: { id: postId },
      select: {
        id: true,
        authorUserId: true,
        clubId: true,
        imageUrl: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    const perm = canEditFeedPost(user, {
      authorUserId: existing.authorUserId,
      clubId: existing.clubId,
    });
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = updatePostSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid post" },
        { status: 400 }
      );
    }

    const nextImageUrl = parsed.data.imageUrl ?? null;
    const updated = await prisma.post.update({
      where: { id: postId },
      data: {
        body: parsed.data.body,
        imageUrl: nextImageUrl,
        videoUrl: parsed.data.videoUrl ?? null,
      },
      include: buildPostInclude(user.id),
    });

    if (existing.imageUrl && existing.imageUrl !== nextImageUrl) {
      await cleanupOrphanedUpload(existing.imageUrl);
    }

    return NextResponse.json({ post: serializeFeedPost(updated, user) });
  } catch (err) {
    console.error("Update post error:", err);
    return NextResponse.json({ error: "Failed to update post" }, { status: 500 });
  }
}

export async function DELETE(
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
    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: {
        id: true,
        authorUserId: true,
        clubId: true,
        imageUrl: true,
      },
    });

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    const perm = canDeleteFeedPost(user, {
      authorUserId: post.authorUserId,
      clubId: post.clubId,
    });
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    await prisma.post.delete({ where: { id: postId } });
    await cleanupOrphanedUpload(post.imageUrl);

    return NextResponse.json({ deleted: true, id: postId });
  } catch (err) {
    console.error("Delete post error:", err);
    return NextResponse.json({ error: "Failed to delete post" }, { status: 500 });
  }
}
