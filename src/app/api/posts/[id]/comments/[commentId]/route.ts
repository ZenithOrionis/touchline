import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; commentId: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const { id: postId, commentId } = await context.params;
    const existing = await prisma.postComment.findUnique({
      where: { id: commentId },
      select: { id: true, postId: true, userId: true },
    });

    if (!existing || existing.postId !== postId) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    }

    if (existing.userId !== user.id && user.role !== "PLATFORM_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.postComment.delete({ where: { id: commentId } });
    const commentCount = await prisma.postComment.count({ where: { postId } });

    return NextResponse.json({ commentCount });
  } catch (err) {
    console.error("Delete comment error:", err);
    return NextResponse.json({ error: "Failed to delete comment" }, { status: 500 });
  }
}
