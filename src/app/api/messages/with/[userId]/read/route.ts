import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages } from "@/lib/permissions";
import { clearDmNotificationsFromPeer, orderUserPair } from "@/lib/direct-messages";

export async function POST(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const user = await getCurrentUser();
    const perm = canAccessDirectMessages(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const { userId: peerUserId } = await context.params;
    const [userOneId, userTwoId] = orderUserPair(user.id, peerUserId);
    const conv = await prisma.conversation.findUnique({
      where: { userOneId_userTwoId: { userOneId, userTwoId } },
      select: { id: true },
    });

    await Promise.all([
      conv
        ? prisma.directMessage.updateMany({
            where: {
              conversationId: conv.id,
              recipientId: user.id,
              readAt: null,
              deletedAt: null,
            },
            data: { readAt: new Date() },
          })
        : Promise.resolve(null),
      conv
        ? prisma.conversationPreference.updateMany({
            where: { conversationId: conv.id, userId: user.id, markedUnread: true },
            data: { markedUnread: false },
          })
        : Promise.resolve(null),
      clearDmNotificationsFromPeer(user.id, peerUserId),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Mark thread read error:", err);
    return NextResponse.json(
      { error: "Failed to mark messages as read" },
      { status: 500 }
    );
  }
}
