import { prisma } from "./db";
import { isMinor } from "./age";
import type { SessionUser } from "./auth";
import { resolvePublicAuthorIdentity } from "./feed-posts";

export interface FriendConversationSummary {
  friendUserId: string;
  displayName: string;
  badge: string;
  region: string | null;
  href: string | null;
  avatarUrl: string | null;
  isMutualFriend: boolean;
  conversationId: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface DirectMessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  isMine: boolean;
  body: string;
  imageUrl: string | null;
  deleted: boolean;
  editedAt: string | null;
  readAt: string | null;
  createdAt: string;
  replyTo: {
    id: string;
    senderId: string;
    body: string;
    deleted: boolean;
  } | null;
}

export function orderUserPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

/** Race-safe lookup-or-create for a canonical (userOneId < userTwoId) DM conversation. */
export async function findOrCreateConversation(
  userOneId: string,
  userTwoId: string,
  touchAt?: Date
): Promise<{ id: string }> {
  const existing = await prisma.conversation.findUnique({
    where: { userOneId_userTwoId: { userOneId, userTwoId } },
    select: { id: true },
  });

  if (existing) {
    if (touchAt) {
      await prisma.conversation.update({
        where: { id: existing.id },
        data: { lastMessageAt: touchAt },
      });
    }
    return existing;
  }

  try {
    return await prisma.conversation.create({
      data: touchAt
        ? { userOneId, userTwoId, lastMessageAt: touchAt }
        : { userOneId, userTwoId },
      select: { id: true },
    });
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      const winner = await prisma.conversation.findUniqueOrThrow({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
        select: { id: true },
      });
      if (touchAt) {
        await prisma.conversation.update({
          where: { id: winner.id },
          data: { lastMessageAt: touchAt },
        });
      }
      return winner;
    }
    throw err;
  }
}

export const DM_MESSAGE_INCLUDE = {
  replyTo: {
    select: {
      id: true,
      senderId: true,
      body: true,
      deletedAt: true,
    },
  },
} as const;

export function serializeDirectMessage(
  msg: {
    id: string;
    conversationId: string;
    senderId: string;
    recipientId: string;
    body: string;
    imageUrl: string | null;
    editedAt: Date | null;
    deletedAt: Date | null;
    readAt: Date | null;
    createdAt: Date;
    replyTo: {
      id: string;
      senderId: string;
      body: string;
      deletedAt: Date | null;
    } | null;
  },
  viewerId: string
): DirectMessageDTO {
  const deleted = Boolean(msg.deletedAt);
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    recipientId: msg.recipientId,
    isMine: msg.senderId === viewerId,
    body: deleted ? "This message was deleted" : msg.body,
    imageUrl: deleted ? null : msg.imageUrl,
    deleted,
    editedAt: msg.editedAt ? msg.editedAt.toISOString() : null,
    readAt: msg.readAt ? msg.readAt.toISOString() : null,
    createdAt: msg.createdAt.toISOString(),
    replyTo: msg.replyTo
      ? {
          id: msg.replyTo.id,
          senderId: msg.replyTo.senderId,
          body: msg.replyTo.deletedAt ? "Deleted message" : msg.replyTo.body,
          deleted: Boolean(msg.replyTo.deletedAt),
        }
      : null,
  };
}

/** Checks whether two users mutually follow each other via PlayerProfile or managed Club. */
export async function areUsersMutualFriends(
  userIdA: string,
  userIdB: string
): Promise<boolean> {
  if (userIdA === userIdB) return false;

  const [userA, userB, follows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userIdA },
      select: {
        playerProfile: { select: { id: true } },
        clubMemberships: { select: { clubId: true } },
      },
    }),
    prisma.user.findUnique({
      where: { id: userIdB },
      select: {
        playerProfile: { select: { id: true } },
        clubMemberships: { select: { clubId: true } },
      },
    }),
    prisma.follow.findMany({
      where: { followerUserId: { in: [userIdA, userIdB] } },
      select: { followerUserId: true, playerProfileId: true, clubId: true },
    }),
  ]);

  if (!userA || !userB) return false;

  const bClubIds = new Set(userB.clubMemberships.map((m) => m.clubId));
  const aClubIds = new Set(userA.clubMemberships.map((m) => m.clubId));

  const aFollowsB = follows.some(
    (f) =>
      f.followerUserId === userIdA &&
      ((userB.playerProfile && f.playerProfileId === userB.playerProfile.id) ||
        (f.clubId && bClubIds.has(f.clubId)))
  );

  const bFollowsA = follows.some(
    (f) =>
      f.followerUserId === userIdB &&
      ((userA.playerProfile && f.playerProfileId === userA.playerProfile.id) ||
        (f.clubId && aClubIds.has(f.clubId)))
  );

  return aFollowsB && bFollowsA;
}

export async function getDmDirectoryForUser(viewer: SessionUser): Promise<{
  friends: FriendConversationSummary[];
  totalUnread: number;
}> {
  const viewerClubIds = viewer.clubs.map((c) => c.clubId);

  const [outgoingFollows, incomingFollows, conversations, unreadCounts] =
    await Promise.all([
      prisma.follow.findMany({
        where: { followerUserId: viewer.id },
        include: {
          playerProfile: {
            select: {
              id: true,
              userId: true,
              displayName: true,
              primaryPosition: true,
              region: true,
              avatarUrl: true,
              user: { select: { id: true, role: true, dateOfBirth: true, suspended: true } },
            },
          },
          club: {
            select: {
              id: true,
              slug: true,
              name: true,
              region: true,
              crestUrl: true,
              memberships: {
                select: {
                  user: { select: { id: true, role: true, dateOfBirth: true, suspended: true } },
                },
              },
            },
          },
        },
      }),
      prisma.follow.findMany({
        where: {
          OR: [
            ...(viewer.playerProfileId
              ? [{ playerProfileId: viewer.playerProfileId }]
              : []),
            ...(viewerClubIds.length > 0 ? [{ clubId: { in: viewerClubIds } }] : []),
          ],
        },
        select: { followerUserId: true },
      }),
      prisma.conversation.findMany({
        where: {
          OR: [{ userOneId: viewer.id }, { userTwoId: viewer.id }],
        },
        include: {
          userOne: {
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
          },
          userTwo: {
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
          },
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              body: true,
              imageUrl: true,
              deletedAt: true,
              createdAt: true,
            },
          },
        },
        orderBy: { lastMessageAt: "desc" },
      }),
      prisma.directMessage.groupBy({
        by: ["conversationId"],
        where: {
          recipientId: viewer.id,
          readAt: null,
          deletedAt: null,
        },
        _count: { _all: true },
      }),
    ]);

  const followerSet = new Set(incomingFollows.map((f) => f.followerUserId));
  const unreadMap = new Map(unreadCounts.map((u) => [u.conversationId, u._count._all]));
  const entryMap = new Map<string, FriendConversationSummary>();

  // Collect all mutual-follow adult friends
  for (const follow of outgoingFollows) {
    if (follow.playerProfile) {
      const targetUser = follow.playerProfile.user;
      if (
        targetUser.id !== viewer.id &&
        !targetUser.suspended &&
        !isMinor(targetUser.dateOfBirth) &&
        followerSet.has(targetUser.id)
      ) {
        entryMap.set(targetUser.id, {
          friendUserId: targetUser.id,
          displayName: follow.playerProfile.displayName,
          badge: follow.playerProfile.primaryPosition,
          region: follow.playerProfile.region,
          href: `/players/${follow.playerProfile.id}`,
          avatarUrl: follow.playerProfile.avatarUrl,
          isMutualFriend: true,
          conversationId: null,
          lastMessagePreview: null,
          lastMessageAt: null,
          unreadCount: 0,
        });
      }
    } else if (follow.club) {
      for (const m of follow.club.memberships) {
        const targetUser = m.user;
        if (
          targetUser.id !== viewer.id &&
          !targetUser.suspended &&
          !isMinor(targetUser.dateOfBirth) &&
          followerSet.has(targetUser.id)
        ) {
          entryMap.set(targetUser.id, {
            friendUserId: targetUser.id,
            displayName: follow.club.name,
            badge: "Club",
            region: follow.club.region,
            href: `/clubs/${follow.club.slug}`,
            avatarUrl: follow.club.crestUrl,
            isMutualFriend: true,
            conversationId: null,
            lastMessagePreview: null,
            lastMessageAt: null,
            unreadCount: 0,
          });
        }
      }
    }
  }

  // Merge existing conversations (including read-only history if someone later unfollowed)
  for (const conv of conversations) {
    const peer = conv.userOneId === viewer.id ? conv.userTwo : conv.userOne;
    if (peer.suspended || isMinor(peer.dateOfBirth)) continue;

    const latest = conv.messages[0];
    const preview = latest
      ? latest.deletedAt
        ? "Message deleted"
        : latest.body || (latest.imageUrl ? "Sent a photo" : null)
      : null;

    const existing = entryMap.get(peer.id);
    const identity = resolvePublicAuthorIdentity(peer);
    const unreadCount = unreadMap.get(conv.id) ?? 0;

    entryMap.set(peer.id, {
      friendUserId: peer.id,
      displayName: existing?.displayName ?? identity.authorName,
      badge: existing?.badge ?? identity.authorBadge,
      region:
        existing?.region ??
        peer.playerProfile?.region ??
        peer.clubMemberships[0]?.club.region ??
        null,
      href: existing?.href ?? identity.authorHref,
      avatarUrl: existing?.avatarUrl ?? identity.authorAvatarUrl,
      isMutualFriend: Boolean(existing?.isMutualFriend),
      conversationId: conv.id,
      lastMessagePreview: preview,
      lastMessageAt: latest
        ? latest.createdAt.toISOString()
        : conv.lastMessageAt.toISOString(),
      unreadCount,
    });
  }

  const friends = Array.from(entryMap.values()).sort((a, b) => {
    if (a.lastMessageAt && b.lastMessageAt) {
      return b.lastMessageAt.localeCompare(a.lastMessageAt);
    }
    if (a.lastMessageAt) return -1;
    if (b.lastMessageAt) return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  const totalUnread = friends.reduce((sum, f) => sum + f.unreadCount, 0);
  return { friends, totalUnread };
}
