import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canInteractWithDmMessage } from "@/lib/permissions";
import { messageActionSchema } from "@/lib/validation";
import { parseJsonBody } from "@/lib/http";
import { aggregateDmReactions } from "@/lib/direct-messages";

export async function POST(
  request: Request,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const [user, params] = await Promise.all([
      getCurrentUser(),
      context.params,
    ]);

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = messageActionSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message action" },
        { status: 400 }
      );
    }

    const { messageId } = params;
    const message = await prisma.directMessage.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        recipientId: true,
        deletedAt: true,
        pinnedAt: true,
        pinnedByUserId: true,
      },
    });

    if (!message) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const perm = canInteractWithDmMessage(user, message, parsed.data.action);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const action = parsed.data.action;
    const now = new Date();

    if (action === "star" || action === "unstar") {
      await prisma.directMessageUserState.upsert({
        where: { messageId_userId: { messageId, userId: user.id } },
        create: {
          messageId,
          userId: user.id,
          starredAt: action === "star" ? now : null,
        },
        update: {
          starredAt: action === "star" ? now : null,
        },
      });
      return NextResponse.json({ ok: true, starred: action === "star" });
    }

    if (action === "delete_for_me") {
      await prisma.directMessageUserState.upsert({
        where: { messageId_userId: { messageId, userId: user.id } },
        create: {
          messageId,
          userId: user.id,
          deletedForUserAt: now,
          starredAt: null,
        },
        update: {
          deletedForUserAt: now,
          starredAt: null,
        },
      });
      return NextResponse.json({ ok: true, deletedForMe: true });
    }

    if (action === "pin" || action === "unpin") {
      if (action === "pin") {
        await prisma.$transaction(async (tx) => {
          const currentPinned = await tx.directMessage.findMany({
            where: {
              conversationId: message.conversationId,
              pinnedAt: { not: null },
              deletedAt: null,
              id: { not: messageId },
            },
            orderBy: { pinnedAt: "asc" },
            select: { id: true },
          });
          // Keep at most 3 pinned messages per conversation (WhatsApp convention)
          if (currentPinned.length >= 3) {
            const overflow = currentPinned.slice(0, currentPinned.length - 2);
            await tx.directMessage.updateMany({
              where: { id: { in: overflow.map((m) => m.id) } },
              data: { pinnedAt: null, pinnedByUserId: null },
            });
          }
          await tx.directMessage.update({
            where: { id: messageId },
            data: { pinnedAt: now, pinnedByUserId: user.id },
          });
        });
        return NextResponse.json({
          ok: true,
          pinnedAt: now.toISOString(),
          pinnedByUserId: user.id,
        });
      }

      await prisma.directMessage.update({
        where: { id: messageId },
        data: { pinnedAt: null, pinnedByUserId: null },
      });
      return NextResponse.json({ ok: true, pinnedAt: null, pinnedByUserId: null });
    }

    if (action === "react" && parsed.data.emoji) {
      const emoji = parsed.data.emoji;
      const existingReaction = await prisma.directMessageReaction.findUnique({
        where: { messageId_userId: { messageId, userId: user.id } },
        select: { id: true, emoji: true },
      });

      if (existingReaction && existingReaction.emoji === emoji) {
        await prisma.directMessageReaction.delete({
          where: { id: existingReaction.id },
        });
      } else {
        await prisma.directMessageReaction.upsert({
          where: { messageId_userId: { messageId, userId: user.id } },
          create: { messageId, userId: user.id, emoji },
          update: { emoji },
        });
      }

      const allReactions = await prisma.directMessageReaction.findMany({
        where: { messageId },
        select: { userId: true, emoji: true },
      });

      return NextResponse.json({
        ok: true,
        reactions: aggregateDmReactions(allReactions, user.id),
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("Message action error:", err);
    return NextResponse.json(
      { error: "Failed to apply message action" },
      { status: 500 }
    );
  }
}
