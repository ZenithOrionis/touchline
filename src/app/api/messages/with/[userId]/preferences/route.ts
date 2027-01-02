import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages } from "@/lib/permissions";
import { conversationPreferenceSchema } from "@/lib/validation";
import { parseJsonBody } from "@/lib/http";
import {
  clearDmNotificationsFromPeer,
  findOrCreateConversation,
  orderUserPair,
} from "@/lib/direct-messages";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const [user, params] = await Promise.all([
      getCurrentUser(),
      context.params,
    ]);
    const perm = canAccessDirectMessages(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const { userId: peerUserId } = params;
    if (peerUserId === user.id) {
      return NextResponse.json(
        { error: "Cannot configure chat preferences with yourself" },
        { status: 400 }
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = conversationPreferenceSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid preference action" },
        { status: 400 }
      );
    }

    const [userOneId, userTwoId] = orderUserPair(user.id, peerUserId);
    const conv = await findOrCreateConversation(userOneId, userTwoId);
    const now = new Date();
    const action = parsed.data.action;

    const updateData: {
      pinnedAt?: Date | null;
      archivedAt?: Date | null;
      muted?: boolean;
      markedUnread?: boolean;
      clearedAt?: Date | null;
    } = {};

    switch (action) {
      case "pin":
        updateData.pinnedAt = now;
        break;
      case "unpin":
        updateData.pinnedAt = null;
        break;
      case "archive":
        updateData.archivedAt = now;
        updateData.pinnedAt = null;
        break;
      case "unarchive":
        updateData.archivedAt = null;
        break;
      case "mute":
        updateData.muted = true;
        break;
      case "unmute":
        updateData.muted = false;
        break;
      case "mark_unread":
        updateData.markedUnread = true;
        break;
      case "mark_read":
        updateData.markedUnread = false;
        break;
      case "clear":
        updateData.clearedAt = now;
        updateData.markedUnread = false;
        break;
    }

    const pref = await prisma.conversationPreference.upsert({
      where: {
        conversationId_userId: { conversationId: conv.id, userId: user.id },
      },
      create: {
        conversationId: conv.id,
        userId: user.id,
        ...updateData,
      },
      update: updateData,
      select: {
        pinnedAt: true,
        archivedAt: true,
        muted: true,
        markedUnread: true,
        clearedAt: true,
      },
    });

    if (action === "mark_read" || action === "clear") {
      await Promise.all([
        prisma.directMessage.updateMany({
          where: {
            conversationId: conv.id,
            recipientId: user.id,
            readAt: null,
            deletedAt: null,
          },
          data: { readAt: now },
        }),
        clearDmNotificationsFromPeer(user.id, peerUserId),
      ]);
    }

    return NextResponse.json({
      conversationId: conv.id,
      preferences: {
        pinnedAt: pref.pinnedAt ? pref.pinnedAt.toISOString() : null,
        archivedAt: pref.archivedAt ? pref.archivedAt.toISOString() : null,
        muted: pref.muted,
        markedUnread: pref.markedUnread,
        clearedAt: pref.clearedAt ? pref.clearedAt.toISOString() : null,
      },
    });
  } catch (err) {
    console.error("Update conversation preference error:", err);
    return NextResponse.json(
      { error: "Failed to update chat settings" },
      { status: 500 }
    );
  }
}
