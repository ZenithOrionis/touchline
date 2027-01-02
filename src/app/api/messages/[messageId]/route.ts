import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages } from "@/lib/permissions";
import { editDirectMessageSchema } from "@/lib/validation";
import { DM_MESSAGE_INCLUDE, serializeDirectMessage } from "@/lib/direct-messages";
import { cleanupOrphanedUpload } from "@/lib/upload-cleanup";
import { parseJsonBody } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const user = await getCurrentUser();
    const perm = canAccessDirectMessages(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const { messageId } = await context.params;
    const existing = await prisma.directMessage.findUnique({
      where: { id: messageId },
      select: { id: true, senderId: true, deletedAt: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    if (existing.senderId !== user.id) {
      return NextResponse.json(
        { error: "Only the sender can edit this message" },
        { status: 403 }
      );
    }

    if (existing.deletedAt) {
      return NextResponse.json(
        { error: "Deleted messages cannot be edited" },
        { status: 400 }
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = editDirectMessageSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message" },
        { status: 400 }
      );
    }

    const updated = await prisma.directMessage.update({
      where: { id: messageId },
      data: { body: parsed.data.body, editedAt: new Date() },
      include: DM_MESSAGE_INCLUDE,
    });

    return NextResponse.json({ message: serializeDirectMessage(updated, user.id) });
  } catch (err) {
    console.error("Edit direct message error:", err);
    return NextResponse.json({ error: "Failed to edit message" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const user = await getCurrentUser();
    const perm = canAccessDirectMessages(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const { messageId } = await context.params;
    const existing = await prisma.directMessage.findUnique({
      where: { id: messageId },
      select: { id: true, senderId: true, imageUrl: true, deletedAt: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    if (existing.senderId !== user.id) {
      return NextResponse.json(
        { error: "Only the sender can delete this message" },
        { status: 403 }
      );
    }

    const updated = await prisma.directMessage.update({
      where: { id: messageId },
      data: {
        body: "",
        imageUrl: null,
        pinnedAt: null,
        pinnedByUserId: null,
        deletedAt: existing.deletedAt ?? new Date(),
      },
      include: DM_MESSAGE_INCLUDE,
    });

    if (existing.imageUrl) {
      await cleanupOrphanedUpload(existing.imageUrl);
    }

    return NextResponse.json({ message: serializeDirectMessage(updated, user.id) });
  } catch (err) {
    console.error("Delete direct message error:", err);
    return NextResponse.json({ error: "Failed to delete message" }, { status: 500 });
  }
}
