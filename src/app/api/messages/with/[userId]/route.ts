import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages, canMessageFriend } from "@/lib/permissions";
import { isMinor } from "@/lib/age";
import { sendDirectMessageSchema } from "@/lib/validation";
import {
  areUsersMutualFriends,
  DM_MESSAGE_INCLUDE,
  findOrCreateConversation,
  orderUserPair,
  serializeDirectMessage,
} from "@/lib/direct-messages";
import { resolvePublicAuthorIdentity } from "@/lib/feed-posts";

async function loadPeerUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      dateOfBirth: true,
      suspended: true,
      playerProfile: {
        select: {
          id: true,
          displayName: true,
          primaryPosition: true,
          region: true,
          avatarUrl: true,
        },
      },
      clubMemberships: {
        take: 1,
        include: {
          club: { select: { name: true, slug: true, crestUrl: true, region: true } },
        },
      },
    },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const user = await getCurrentUser();
  const perm = canAccessDirectMessages(user);
  if (!perm.allowed || !user) {
    return NextResponse.json({ error: perm.reason }, { status: perm.status });
  }

  const { userId: peerUserId } = await context.params;
  if (peerUserId === user.id) {
    return NextResponse.json(
      { error: "You cannot open a direct message thread with yourself" },
      { status: 400 }
    );
  }

  const peer = await loadPeerUser(peerUserId);
  if (!peer || peer.suspended) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (isMinor(peer.dateOfBirth)) {
    return NextResponse.json(
      { error: "Private messaging with under-18 accounts is strictly prohibited." },
      { status: 403 }
    );
  }

  const [mutual, [userOneId, userTwoId]] = await Promise.all([
    areUsersMutualFriends(user.id, peer.id),
    Promise.resolve(orderUserPair(user.id, peer.id)),
  ]);

  let conversation = await prisma.conversation.findUnique({
    where: { userOneId_userTwoId: { userOneId, userTwoId } },
    select: { id: true },
  });

  if (!conversation && !mutual) {
    return NextResponse.json(
      { error: "Direct messages are only available between friends who follow each other." },
      { status: 403 }
    );
  }

  if (!conversation && mutual) {
    conversation = await findOrCreateConversation(userOneId, userTwoId);
  }

  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  // Mark incoming unread messages as read
  await prisma.directMessage.updateMany({
    where: {
      conversationId: conversation.id,
      recipientId: user.id,
      readAt: null,
      deletedAt: null,
    },
    data: { readAt: new Date() },
  });

  const rows = await prisma.directMessage.findMany({
    where: { conversationId: conversation.id },
    include: DM_MESSAGE_INCLUDE,
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  const identity = resolvePublicAuthorIdentity(peer);

  return NextResponse.json(
    {
      conversationId: conversation.id,
      canSend: mutual,
      friend: {
        userId: peer.id,
        displayName: identity.authorName,
        badge: identity.authorBadge,
        region:
          peer.playerProfile?.region ??
          peer.clubMemberships[0]?.club.region ??
          null,
        href: identity.authorHref,
        avatarUrl: identity.authorAvatarUrl,
        isMutualFriend: mutual,
      },
      messages: rows.map((m) => serializeDirectMessage(m, user.id)),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { userId: peerUserId } = await context.params;

    const peer = await loadPeerUser(peerUserId);
    if (!peer || peer.suspended) {
      return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
    }

    const mutual = user ? await areUsersMutualFriends(user.id, peer.id) : false;
    const perm = canMessageFriend(
      user,
      { id: peer.id, suspended: peer.suspended, dateOfBirth: peer.dateOfBirth },
      mutual
    );
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const body = await request.json();
    const parsed = sendDirectMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message" },
        { status: 400 }
      );
    }

    const [userOneId, userTwoId] = orderUserPair(user.id, peer.id);
    const now = new Date();

    const conversation = await findOrCreateConversation(userOneId, userTwoId, now);

    if (parsed.data.replyToId) {
      const replyTarget = await prisma.directMessage.findUnique({
        where: { id: parsed.data.replyToId },
        select: { conversationId: true },
      });
      if (!replyTarget || replyTarget.conversationId !== conversation.id) {
        return NextResponse.json(
          { error: "Reply target does not belong to this conversation" },
          { status: 400 }
        );
      }
    }

    const created = await prisma.directMessage.create({
      data: {
        conversationId: conversation.id,
        senderId: user.id,
        recipientId: peer.id,
        body: parsed.data.body,
        imageUrl: parsed.data.imageUrl ?? null,
        replyToId: parsed.data.replyToId ?? null,
      },
      include: DM_MESSAGE_INCLUDE,
    });

    // Notify recipient in-app if they don't already have an unread DM notification from this sender
    const senderInfo = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        role: true,
        playerProfile: { select: { id: true, displayName: true, primaryPosition: true, avatarUrl: true } },
        clubMemberships: { take: 1, include: { club: { select: { name: true, slug: true, crestUrl: true } } } },
      },
    });
    const senderName = senderInfo
      ? resolvePublicAuthorIdentity(senderInfo).authorName
      : "A friend";

    const existingUnreadNotif = await prisma.notification.findFirst({
      where: {
        userId: peer.id,
        type: "DIRECT_MESSAGE",
        linkUrl: `/messages?friend=${user.id}`,
        read: false,
      },
      select: { id: true },
    });

    if (!existingUnreadNotif) {
      await prisma.notification.create({
        data: {
          userId: peer.id,
          type: "DIRECT_MESSAGE",
          title: `New message from ${senderName}`,
          body: parsed.data.body
            ? parsed.data.body.slice(0, 120)
            : "Sent you a photo",
          linkUrl: `/messages?friend=${user.id}`,
        },
      });
    }

    return NextResponse.json(
      {
        conversationId: conversation.id,
        message: serializeDirectMessage(created, user.id),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Send direct message error:", err);
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}
