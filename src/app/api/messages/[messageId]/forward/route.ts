import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canInteractWithDmMessage, canMessageFriend } from "@/lib/permissions";
import { forwardMessageSchema } from "@/lib/validation";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  computeMutualFromFollows,
  findOrCreateConversation,
  orderUserPair,
} from "@/lib/direct-messages";
import { sendDmPushNotification } from "@/lib/push";

export async function POST(
  request: Request,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const [user, params] = await Promise.all([
      getCurrentUser(),
      context.params,
    ]);
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `dm:forward:${user.id}:${ip}`,
      limit: 20,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = forwardMessageSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid forward targets" },
        { status: 400 }
      );
    }

    const source = await prisma.directMessage.findUnique({
      where: { id: params.messageId },
      select: {
        id: true,
        senderId: true,
        recipientId: true,
        body: true,
        imageUrl: true,
        deletedAt: true,
      },
    });
    if (!source) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const perm = canInteractWithDmMessage(user, source, "forward");
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const uniqueTargets = Array.from(new Set(parsed.data.targetUserIds)).filter(
      (id) => id !== user.id
    );
    if (uniqueTargets.length === 0) {
      return NextResponse.json(
        { error: "Select at least one mutual friend to forward to" },
        { status: 400 }
      );
    }

    const [peers, follows] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: uniqueTargets } },
        select: {
          id: true,
          suspended: true,
          dateOfBirth: true,
          playerProfile: { select: { id: true, consentStatus: true } },
          clubMemberships: { select: { clubId: true } },
        },
      }),
      prisma.follow.findMany({
        where: { followerUserId: { in: [user.id, ...uniqueTargets] } },
        select: { followerUserId: true, playerProfileId: true, clubId: true },
      }),
    ]);

    const viewerInfo = {
      id: user.id,
      playerProfileId: user.playerProfileId,
      clubIds: user.clubs.map((c) => c.clubId),
    };

    const allowedPeers = peers.filter((peer) => {
      const mutual = computeMutualFromFollows(
        viewerInfo,
        {
          id: peer.id,
          playerProfileId: peer.playerProfile?.id ?? null,
          clubIds: peer.clubMemberships.map((m) => m.clubId),
        },
        follows
      );
      return canMessageFriend(
        user,
        {
          id: peer.id,
          suspended: peer.suspended,
          dateOfBirth: peer.dateOfBirth,
          consentStatus: peer.playerProfile?.consentStatus ?? null,
        },
        mutual
      ).allowed;
    });

    if (allowedPeers.length === 0) {
      return NextResponse.json(
        { error: "No eligible mutual-friend recipients found" },
        { status: 403 }
      );
    }

    const now = new Date();
    const senderName =
      user.role === "CLUB_ADMIN" && user.clubs[0]?.clubName
        ? user.clubs[0].clubName
        : user.playerDisplayName ?? "A friend";

    const delivered: Array<{ peerUserId: string; conversationId: string; messageId: string }> = [];
    const pushTargets: Array<{
      recipientUserId: string;
      senderUserId: string;
      senderName: string;
      conversationId: string;
      body: string;
      hasImage: boolean;
    }> = [];

    await Promise.all(
      allowedPeers.map(async (peer) => {
        const [u1, u2] = orderUserPair(user.id, peer.id);
        const conv = await findOrCreateConversation(u1, u2, now);
        const [pref, existingNotif] = await Promise.all([
          prisma.conversationPreference.findUnique({
            where: {
              conversationId_userId: { conversationId: conv.id, userId: peer.id },
            },
            select: { muted: true, archivedAt: true },
          }),
          prisma.notification.findFirst({
            where: {
              userId: peer.id,
              type: "DIRECT_MESSAGE",
              linkUrl: `/messages?friend=${user.id}`,
              read: false,
            },
            select: { id: true },
          }),
        ]);

        const created = await prisma.directMessage.create({
          data: {
            conversationId: conv.id,
            senderId: user.id,
            recipientId: peer.id,
            body: source.body,
            imageUrl: source.imageUrl,
            forwarded: true,
          },
          select: { id: true },
        });

        delivered.push({
          peerUserId: peer.id,
          conversationId: conv.id,
          messageId: created.id,
        });

        if (!pref?.muted) {
          pushTargets.push({
            recipientUserId: peer.id,
            senderUserId: user.id,
            senderName,
            conversationId: conv.id,
            body: source.body,
            hasImage: Boolean(source.imageUrl),
          });
        }

        if (!pref?.muted && !existingNotif) {
          await prisma.notification.create({
            data: {
              userId: peer.id,
              type: "DIRECT_MESSAGE",
              title: `New message from ${senderName}`,
              body: source.body ? source.body.slice(0, 120) : "Forwarded you a photo.",
              linkUrl: `/messages?friend=${user.id}`,
            },
          });
        }
        if (pref?.archivedAt && !pref.muted) {
          await prisma.conversationPreference.update({
            where: {
              conversationId_userId: { conversationId: conv.id, userId: peer.id },
            },
            data: { archivedAt: null },
          });
        }
      })
    );

    if (pushTargets.length > 0) {
      after(async () => {
        await Promise.allSettled(
          pushTargets.map((target) => sendDmPushNotification(target))
        );
      });
    }

    return NextResponse.json({ ok: true, deliveredCount: delivered.length, delivered });
  } catch (err) {
    console.error("Forward direct message error:", err);
    return NextResponse.json(
      { error: "Failed to forward message" },
      { status: 500 }
    );
  }
}
