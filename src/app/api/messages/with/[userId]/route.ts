import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessDirectMessages, canMessageFriend } from "@/lib/permissions";
import { sendDirectMessageSchema } from "@/lib/validation";
import {
  computeMutualFromFollows,
  DM_MESSAGE_INCLUDE,
  findOrCreateConversation,
  loadThreadWithPeerFast,
  orderUserPair,
  serializeDirectMessage,
} from "@/lib/direct-messages";
import {
  getClientIp,
  parseJsonBody,
  parseOptionalDateParam,
} from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { sendDmPushNotification } from "@/lib/push";

export async function GET(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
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

    const url = new URL(request.url);
    const before = parseOptionalDateParam(url.searchParams.get("before"));
    const searchQuery = url.searchParams.get("q")?.trim() || undefined;

    const result = await loadThreadWithPeerFast(user, peerUserId, {
      before,
      searchQuery,
    });
    if (result.status !== 200) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      {
        conversationId: result.conversationId,
        canSend: result.canSend,
        hasMoreOlder: result.hasMoreOlder,
        clearedUnreadCount: result.clearedUnreadCount,
        threadMeta: result.threadMeta,
        friend: result.friend,
        messages: result.messages,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Load direct message thread error:", err);
    return NextResponse.json(
      { error: "Failed to load conversation" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const [user, params] = await Promise.all([
      getCurrentUser(),
      context.params,
    ]);
    const auth = canAccessDirectMessages(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `dm:send:${user.id}:${ip}`,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(
        rate.retryAfterSeconds,
        "Messaging rate limit reached temporarily. Please wait a moment."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = sendDirectMessageSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message" },
        { status: 400 }
      );
    }

    const { userId: peerUserId } = params;

    const [peer, follows, existingUnreadNotif] = await Promise.all([
      prisma.user.findUnique({
        where: { id: peerUserId },
        select: {
          id: true,
          suspended: true,
          dateOfBirth: true,
          playerProfile: { select: { id: true, consentStatus: true } },
          clubMemberships: { select: { clubId: true } },
        },
      }),
      prisma.follow.findMany({
        where: { followerUserId: { in: [user.id, peerUserId] } },
        select: { followerUserId: true, playerProfileId: true, clubId: true },
      }),
      prisma.notification.findFirst({
        where: {
          userId: peerUserId,
          type: "DIRECT_MESSAGE",
          linkUrl: `/messages?friend=${user.id}`,
          read: false,
        },
        select: { id: true },
      }),
    ]);

    if (!peer || peer.suspended) {
      return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
    }

    const mutual = computeMutualFromFollows(
      {
        id: user.id,
        playerProfileId: user.playerProfileId,
        clubIds: user.clubs.map((c) => c.clubId),
      },
      {
        id: peer.id,
        playerProfileId: peer.playerProfile?.id ?? null,
        clubIds: peer.clubMemberships.map((m) => m.clubId),
      },
      follows
    );

    const perm = canMessageFriend(
      user,
      {
        id: peer.id,
        suspended: peer.suspended,
        dateOfBirth: peer.dateOfBirth,
        consentStatus: peer.playerProfile?.consentStatus ?? null,
      },
      mutual
    );
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const [userOneId, userTwoId] = orderUserPair(user.id, peer.id);
    const now = new Date();
    const conversation = await findOrCreateConversation(userOneId, userTwoId, now);

    const [replyTarget, peerPref] = await Promise.all([
      parsed.data.replyToId
        ? prisma.directMessage.findUnique({
            where: { id: parsed.data.replyToId },
            select: { conversationId: true },
          })
        : Promise.resolve(null),
      prisma.conversationPreference.findUnique({
        where: {
          conversationId_userId: { conversationId: conversation.id, userId: peer.id },
        },
        select: { muted: true, archivedAt: true },
      }),
    ]);

    if (parsed.data.replyToId && (!replyTarget || replyTarget.conversationId !== conversation.id)) {
      return NextResponse.json(
        { error: "Reply target does not belong to this conversation" },
        { status: 400 }
      );
    }

    const senderName =
      user.role === "CLUB_ADMIN" && user.clubs[0]?.clubName
        ? user.clubs[0].clubName
        : user.playerDisplayName ?? "A friend";

    const shouldNotify = !peerPref?.muted && !existingUnreadNotif;
    const shouldUnarchivePeer = Boolean(peerPref?.archivedAt && !peerPref.muted);

    const [created] = await Promise.all([
      prisma.directMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: user.id,
          recipientId: peer.id,
          body: parsed.data.body,
          imageUrl: parsed.data.imageUrl ?? null,
          replyToId: parsed.data.replyToId ?? null,
        },
        include: DM_MESSAGE_INCLUDE,
      }),
      shouldNotify
        ? prisma.notification.create({
            data: {
              userId: peer.id,
              type: "DIRECT_MESSAGE",
              title: `New message from ${senderName}`,
              body: parsed.data.body
                ? parsed.data.body.slice(0, 120)
                : "Sent you a photo.",
              linkUrl: `/messages?friend=${user.id}`,
            },
          })
        : Promise.resolve(null),
      shouldUnarchivePeer
        ? prisma.conversationPreference.update({
            where: {
              conversationId_userId: { conversationId: conversation.id, userId: peer.id },
            },
            data: { archivedAt: null },
          })
        : Promise.resolve(null),
    ]);

    if (!peerPref?.muted) {
      after(async () => {
        await sendDmPushNotification({
          recipientUserId: peer.id,
          senderUserId: user.id,
          senderName,
          conversationId: conversation.id,
          body: parsed.data.body,
          hasImage: Boolean(parsed.data.imageUrl),
        });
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
