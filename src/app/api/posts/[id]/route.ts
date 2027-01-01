import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canDeleteFeedPost, requireAuthenticated } from "@/lib/permissions";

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

    // Clean up orphaned uploaded image bytes if no other record references this URL
    if (post.imageUrl && post.imageUrl.startsWith("/api/uploads/")) {
      const filename = post.imageUrl.replace("/api/uploads/", "");
      const [otherPosts, profiles, achievements, clubs] = await Promise.all([
        prisma.post.count({ where: { imageUrl: post.imageUrl } }),
        prisma.playerProfile.count({ where: { avatarUrl: post.imageUrl } }),
        prisma.achievement.count({ where: { imageUrl: post.imageUrl } }),
        prisma.club.count({ where: { crestUrl: post.imageUrl } }),
      ]);
      if (otherPosts + profiles + achievements + clubs === 0) {
        await prisma.uploadedFile.deleteMany({ where: { filename } });
      }
    }

    return NextResponse.json({ deleted: true, id: postId });
  } catch (err) {
    console.error("Delete post error:", err);
    return NextResponse.json({ error: "Failed to delete post" }, { status: 500 });
  }
}
