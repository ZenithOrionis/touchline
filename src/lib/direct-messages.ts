import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { SessionUser } from "./auth";
import { isMinor } from "./age";
import { resolvePublicAuthorIdentity } from "./feed-posts";
import {
  aggregateDmReactions,
  extractSafeUrlsFromText,
  resolvePostClearMessagePreview,
  shouldIncludeMessageAfterClear,
  sortDmConversationsForDirectory,
  type DirectMessageDTO,
  type DirectMessageReactionSummary,
  type FollowBackCandidate,
  type FriendConversationSummary,
  type StarredMessageItem,
} from "./direct-messages-shared";

export {
  aggregateDmReactions,
  extractSafeUrlsFromText,
  resolvePostClearMessagePreview,
  shouldIncludeMessageAfterClear,
  sortDmConversationsForDirectory,
  type DirectMessageDTO,
  type DirectMessageReactionSummary,
  type FollowBackCandidate,
  type FriendConversationSummary,
  type StarredMessageItem,
};

export function clearDmNotificationsFromPeer(viewerId: string, peerUserId: string) {
  return prisma.notification.deleteMany({
    where: {
      userId: viewerId,
      type: "DIRECT_MESSAGE",
      linkUrl: `/messages?friend=${peerUserId}`,
    },
  });
}

export function orderUserPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

/** Atomic, single-round-trip lookup-or-create for a canonical (userOneId < userTwoId) DM conversation. */
export async function findOrCreateConversation(
  userOneId: string,
  userTwoId: string,
  touchAt?: Date
): Promise<{ id: string }> {
  const id = `conv_${crypto.randomBytes(12).toString("hex")}`;
  const now = touchAt ?? new Date();
  const rows = touchAt
    ? await prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO "Conversation" ("id", "userOneId", "userTwoId", "lastMessageAt", "createdAt", "updatedAt")
        VALUES (${id}, ${userOneId}, ${userTwoId}, ${now}, ${now}, ${now})
        ON CONFLICT ("userOneId", "userTwoId") DO UPDATE
          SET "lastMessageAt" = EXCLUDED."lastMessageAt",
              "updatedAt" = EXCLUDED."updatedAt"
        RETURNING "id"
      `
    : await prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO "Conversation" ("id", "userOneId", "userTwoId", "lastMessageAt", "createdAt", "updatedAt")
        VALUES (${id}, ${userOneId}, ${userTwoId}, ${now}, ${now}, ${now})
        ON CONFLICT ("userOneId", "userTwoId") DO UPDATE
          SET "updatedAt" = EXCLUDED."updatedAt"
        RETURNING "id"
      `;

  return rows[0]!;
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
    forwarded?: boolean;
    pinnedAt?: Date | null;
    pinnedByUserId?: string | null;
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
  viewerId: string,
  extras?: {
    starred?: boolean;
    reactions?: DirectMessageReactionSummary[];
  }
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
    forwarded: Boolean(msg.forwarded) && !deleted,
    pinnedAt: !deleted && msg.pinnedAt ? msg.pinnedAt.toISOString() : null,
    pinnedByUserId: !deleted ? msg.pinnedByUserId ?? null : null,
    starred: !deleted && Boolean(extras?.starred),
    reactions: !deleted ? extras?.reactions ?? [] : [],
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

export function computeMutualFromFollows(
  viewer: { id: string; playerProfileId: string | null; clubIds: string[] },
  peer: { id: string; playerProfileId: string | null; clubIds: string[] },
  follows: Array<{
    followerUserId: string;
    playerProfileId: string | null;
    clubId: string | null;
  }>
): boolean {
  const viewerClubSet = new Set(viewer.clubIds);
  const peerClubSet = new Set(peer.clubIds);

  const viewerFollowsPeer = follows.some(
    (f) =>
      f.followerUserId === viewer.id &&
      ((peer.playerProfileId && f.playerProfileId === peer.playerProfileId) ||
        (f.clubId && peerClubSet.has(f.clubId)))
  );

  const peerFollowsViewer = follows.some(
    (f) =>
      f.followerUserId === peer.id &&
      ((viewer.playerProfileId && f.playerProfileId === viewer.playerProfileId) ||
        (f.clubId && viewerClubSet.has(f.clubId)))
  );

  return viewerFollowsPeer && peerFollowsViewer;
}

interface RawPeerRow {
  id: string;
  role: string;
  dateOfBirth: Date | string;
  suspended: boolean;
  playerProfileId: string | null;
  displayName: string | null;
  primaryPosition: string | null;
  playerRegion: string | null;
  avatarUrl: string | null;
  consentStatus: string | null;
  clubIds: string[] | string;
  firstClubName: string | null;
  firstClubSlug: string | null;
  firstClubCrestUrl: string | null;
  firstClubRegion: string | null;
}

interface RawMessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  body: string;
  imageUrl: string | null;
  forwarded: boolean;
  pinnedAt: Date | string | null;
  pinnedByUserId: string | null;
  editedAt: Date | string | null;
  deletedAt: Date | string | null;
  readAt: Date | string | null;
  createdAt: Date | string;
  replyToId: string | null;
  replyToSenderId: string | null;
  replyToBody: string | null;
  replyToDeletedAt: Date | string | null;
  starredAt: Date | string | null;
  reactions: Array<{ userId: string; emoji: string }> | string | null;
}

function toDateOrNull(val: Date | string | null | undefined): Date | null {
  if (!val) return null;
  return val instanceof Date ? val : new Date(val);
}

function toDateRequired(val: Date | string): Date {
  return val instanceof Date ? val : new Date(val);
}

function parseReactionsJson(
  raw: Array<{ userId: string; emoji: string }> | string | null | undefined
): Array<{ userId: string; emoji: string }> {
  if (!raw) return [];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? (parsed as Array<{ userId: string; emoji: string }>)
        : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(raw) ? raw : [];
}

function mapRawMessage(row: RawMessageRow, viewerId: string): DirectMessageDTO {
  const reactions = aggregateDmReactions(parseReactionsJson(row.reactions), viewerId);
  return serializeDirectMessage(
    {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      recipientId: row.recipientId,
      body: row.body,
      imageUrl: row.imageUrl,
      forwarded: Boolean(row.forwarded),
      pinnedAt: toDateOrNull(row.pinnedAt),
      pinnedByUserId: row.pinnedByUserId ?? null,
      editedAt: toDateOrNull(row.editedAt),
      deletedAt: toDateOrNull(row.deletedAt),
      readAt: toDateOrNull(row.readAt),
      createdAt: toDateRequired(row.createdAt),
      replyTo: row.replyToId
        ? {
            id: row.replyToId,
            senderId: row.replyToSenderId ?? "",
            body: row.replyToBody ?? "",
            deletedAt: toDateOrNull(row.replyToDeletedAt),
          }
        : null,
    },
    viewerId,
    {
      starred: Boolean(row.starredAt),
      reactions,
    }
  );
}

const THREAD_PAGE_SIZE = 60;

async function fetchThreadMessagesSql(
  conversationId: string,
  viewerId: string,
  options?: { before?: Date; searchQuery?: string; limit?: number }
): Promise<{ rows: RawMessageRow[]; hasMoreOlder: boolean }> {
  const limit = Math.min(Math.max(options?.limit ?? THREAD_PAGE_SIZE, 1), 100);
  const fetchLimit = limit + 1;
  const searchPattern = options?.searchQuery?.trim()
    ? `%${options.searchQuery.trim()}%`
    : null;

  const beforeCond = options?.before
    ? Prisma.sql`AND m."createdAt" < ${options.before}`
    : Prisma.empty;
  const searchCond = searchPattern
    ? Prisma.sql`AND m."deletedAt" IS NULL AND m."body" ILIKE ${searchPattern}`
    : Prisma.empty;

  const rawRows = await prisma.$queryRaw<RawMessageRow[]>`
    SELECT
      m."id",
      m."conversationId",
      m."senderId",
      m."recipientId",
      m."body",
      m."imageUrl",
      m."forwarded",
      m."pinnedAt",
      m."pinnedByUserId",
      m."editedAt",
      m."deletedAt",
      m."readAt",
      m."createdAt",
      r."id" AS "replyToId",
      r."senderId" AS "replyToSenderId",
      r."body" AS "replyToBody",
      r."deletedAt" AS "replyToDeletedAt",
      mus."starredAt",
      (
        SELECT COALESCE(json_agg(json_build_object(
          'userId', dmr."userId",
          'emoji', dmr."emoji"
        )), '[]'::json)
        FROM "DirectMessageReaction" dmr
        WHERE dmr."messageId" = m."id"
      ) AS "reactions"
    FROM "DirectMessage" m
    LEFT JOIN "ConversationPreference" cp
      ON cp."conversationId" = m."conversationId" AND cp."userId" = ${viewerId}
    LEFT JOIN "DirectMessageUserState" mus
      ON mus."messageId" = m."id" AND mus."userId" = ${viewerId}
    LEFT JOIN "DirectMessage" r ON r."id" = m."replyToId"
    WHERE m."conversationId" = ${conversationId}
      AND mus."deletedForUserAt" IS NULL
      AND (
        cp."clearedAt" IS NULL
        OR m."createdAt" > cp."clearedAt"
        OR mus."starredAt" IS NOT NULL
        OR (m."pinnedAt" IS NOT NULL AND m."deletedAt" IS NULL)
      )
      ${beforeCond}
      ${searchCond}
    ORDER BY m."createdAt" DESC
    LIMIT ${fetchLimit}
  `;

  const hasMoreOlder = rawRows.length > limit;
  const sliced = hasMoreOlder ? rawRows.slice(0, limit) : rawRows;
  sliced.reverse();
  return { rows: sliced, hasMoreOlder };
}

/**
 * Loads peer identity, mutual-follow status, conversation preferences, and latest 60 messages
 * in a single parallel DB round-trip.
 */
export async function loadThreadWithPeerFast(
  viewer: SessionUser,
  peerUserId: string,
  options?: { before?: Date; searchQuery?: string }
) {
  const [userOneId, userTwoId] = orderUserPair(viewer.id, peerUserId);

  const [peerRows, follows, convRows] = await Promise.all([
    prisma.$queryRaw<RawPeerRow[]>`
      SELECT
        u."id",
        u."role",
        u."dateOfBirth",
        u."suspended",
        pp."id" AS "playerProfileId",
        pp."displayName" AS "displayName",
        pp."primaryPosition" AS "primaryPosition",
        pp."region" AS "playerRegion",
        pp."avatarUrl" AS "avatarUrl",
        pp."consentStatus" AS "consentStatus",
        COALESCE(
          (
            SELECT json_agg(cm."clubId")
            FROM "ClubMembership" cm
            WHERE cm."userId" = u."id"
          ),
          '[]'::json
        ) AS "clubIds",
        c."name" AS "firstClubName",
        c."slug" AS "firstClubSlug",
        c."crestUrl" AS "firstClubCrestUrl",
        c."region" AS "firstClubRegion"
      FROM "User" u
      LEFT JOIN "PlayerProfile" pp ON pp."userId" = u."id"
      LEFT JOIN LATERAL (
        SELECT cl."name", cl."slug", cl."crestUrl", cl."region"
        FROM "ClubMembership" cm2
        JOIN "Club" cl ON cl."id" = cm2."clubId"
        WHERE cm2."userId" = u."id"
        ORDER BY cm2."createdAt" ASC
        LIMIT 1
      ) c ON true
      WHERE u."id" = ${peerUserId}
      LIMIT 1
    `,
    prisma.follow.findMany({
      where: { followerUserId: { in: [viewer.id, peerUserId] } },
      select: { followerUserId: true, playerProfileId: true, clubId: true },
    }),
    prisma.conversation.findUnique({
      where: { userOneId_userTwoId: { userOneId, userTwoId } },
      select: {
        id: true,
        preferences: {
          where: { userId: viewer.id },
          select: {
            pinnedAt: true,
            archivedAt: true,
            muted: true,
            markedUnread: true,
            clearedAt: true,
          },
          take: 1,
        },
      },
    }),
  ]);

  const peer = peerRows[0];
  if (!peer || peer.suspended) {
    return { status: 404 as const, error: "User not found" };
  }

  const peerClubIds =
    typeof peer.clubIds === "string"
      ? (JSON.parse(peer.clubIds) as string[])
      : peer.clubIds;

  const mutual = computeMutualFromFollows(
    {
      id: viewer.id,
      playerProfileId: viewer.playerProfileId,
      clubIds: viewer.clubs.map((c) => c.clubId),
    },
    {
      id: peer.id,
      playerProfileId: peer.playerProfileId,
      clubIds: peerClubIds ?? [],
    },
    follows
  );

  if (!convRows && !mutual) {
    return {
      status: 403 as const,
      error: "Direct messages are only available between friends who follow each other.",
    };
  }

  let conversationId = convRows?.id ?? null;
  const pref = convRows?.preferences[0] ?? null;

  if (!conversationId && mutual) {
    const created = await findOrCreateConversation(userOneId, userTwoId);
    conversationId = created.id;
  }

  if (!conversationId) {
    return { status: 404 as const, error: "Conversation not found" };
  }

  const { rows: finalMsgRowsRaw, hasMoreOlder } = await fetchThreadMessagesSql(
    conversationId,
    viewer.id,
    options
  );
  let finalMsgRows = finalMsgRowsRaw;

  const unreadIds = finalMsgRows
    .filter((m) => m.recipientId === viewer.id && !m.readAt && !m.deletedAt)
    .map((m) => m.id);

  // Only execute write queries on thread load when there are unread messages or markedUnread flag
  if (unreadIds.length > 0 || pref?.markedUnread) {
    const now = new Date();
    await Promise.all([
      unreadIds.length > 0
        ? prisma.directMessage.updateMany({
            where: { id: { in: unreadIds } },
            data: { readAt: now },
          })
        : Promise.resolve(null),
      unreadIds.length > 0
        ? clearDmNotificationsFromPeer(viewer.id, peerUserId)
        : Promise.resolve(null),
      pref?.markedUnread
        ? prisma.conversationPreference.update({
            where: {
              conversationId_userId: { conversationId, userId: viewer.id },
            },
            data: { markedUnread: false },
          })
        : Promise.resolve(null),
    ]);
    const unreadSet = new Set(unreadIds);
    finalMsgRows = finalMsgRows.map((m) =>
      unreadSet.has(m.id) ? { ...m, readAt: now } : m
    );
  }

  const identity = resolvePublicAuthorIdentity({
    role: peer.role,
    playerProfile: peer.playerProfileId
      ? {
          id: peer.playerProfileId,
          displayName: peer.displayName ?? "Player",
          primaryPosition: peer.primaryPosition ?? "",
          avatarUrl: peer.avatarUrl,
        }
      : null,
    clubMemberships: peer.firstClubName
      ? [
          {
            club: {
              name: peer.firstClubName,
              slug: peer.firstClubSlug ?? "",
              crestUrl: peer.firstClubCrestUrl,
            },
          },
        ]
      : [],
  });

  const peerDob =
    peer.dateOfBirth instanceof Date
      ? peer.dateOfBirth
      : new Date(peer.dateOfBirth);
  const viewerWithdrawnMinor =
    isMinor(viewer.dateOfBirth) && viewer.consentStatus === "WITHDRAWN";
  const peerWithdrawnMinor =
    isMinor(peerDob) && peer.consentStatus === "WITHDRAWN";
  const canSend = mutual && !viewerWithdrawnMinor && !peerWithdrawnMinor;

  return {
    status: 200 as const,
    conversationId,
    canSend,
    hasMoreOlder,
    clearedUnreadCount: unreadIds.length,
    threadMeta: {
      pinnedAt: pref?.pinnedAt ? pref.pinnedAt.toISOString() : null,
      archivedAt: pref?.archivedAt ? pref.archivedAt.toISOString() : null,
      muted: Boolean(pref?.muted),
      markedUnread: false,
      clearedAt: pref?.clearedAt ? pref.clearedAt.toISOString() : null,
    },
    friend: {
      userId: peer.id,
      displayName: identity.authorName,
      badge: identity.authorBadge,
      region: peer.playerRegion ?? peer.firstClubRegion ?? null,
      href: identity.authorHref,
      avatarUrl: identity.authorAvatarUrl,
      isMutualFriend: mutual,
    },
    messages: finalMsgRows.map((m) => mapRawMessage(m, viewer.id)),
  };
}

/** Loads latest 60 messages for an already-known conversationId via flat SQL and clears unread/DM notifications. */
export async function loadInitialMessagesByConversationId(
  viewerId: string,
  conversationId: string,
  unreadCount: number,
  peerUserId?: string,
  markedUnread = false
): Promise<{ messages: DirectMessageDTO[]; hasMoreOlder: boolean }> {
  const now = new Date();
  const [, , , fetched] = await Promise.all([
    unreadCount > 0
      ? prisma.directMessage.updateMany({
          where: {
            conversationId,
            recipientId: viewerId,
            readAt: null,
            deletedAt: null,
          },
          data: { readAt: now },
        })
      : Promise.resolve(null),
    peerUserId && unreadCount > 0
      ? clearDmNotificationsFromPeer(viewerId, peerUserId)
      : Promise.resolve(null),
    markedUnread
      ? prisma.conversationPreference.updateMany({
          where: { conversationId, userId: viewerId, markedUnread: true },
          data: { markedUnread: false },
        })
      : Promise.resolve(null),
    fetchThreadMessagesSql(conversationId, viewerId),
  ]);

  return {
    messages: fetched.rows.map((m) =>
      mapRawMessage(
        unreadCount > 0 && m.recipientId === viewerId && !m.readAt && !m.deletedAt
          ? { ...m, readAt: now }
          : m,
        viewerId
      )
    ),
    hasMoreOlder: fetched.hasMoreOlder,
  };
}

interface RawOutgoingRow {
  targetUserId: string;
  targetSuspended: boolean;
  displayName: string;
  badge: string;
  region: string | null;
  href: string;
  avatarUrl: string | null;
}

interface RawIncomingRow {
  followerUserId: string;
  suspended: boolean;
  playerProfileId: string | null;
  displayName: string | null;
  primaryPosition: string | null;
  playerRegion: string | null;
  avatarUrl: string | null;
  clubSlug: string | null;
  clubName: string | null;
  clubRegion: string | null;
  clubCrestUrl: string | null;
}

interface RawConversationDirectoryRow {
  conversationId: string;
  lastMessageAt: Date | string;
  pinnedAt: Date | string | null;
  archivedAt: Date | string | null;
  muted: boolean | null;
  markedUnread: boolean | null;
  clearedAt: Date | string | null;
  peerUserId: string;
  peerRole: string;
  peerSuspended: boolean;
  playerProfileId: string | null;
  displayName: string | null;
  primaryPosition: string | null;
  playerRegion: string | null;
  avatarUrl: string | null;
  clubName: string | null;
  clubSlug: string | null;
  clubCrestUrl: string | null;
  clubRegion: string | null;
  latestBody: string | null;
  latestImageUrl: string | null;
  latestDeletedAt: Date | string | null;
  latestCreatedAt: Date | string | null;
  unreadCount: number | bigint;
}

/**
 * Fetches mutual friends, follow-back candidates, and conversations with per-user
 * pin/archive/mute/unread/clear preferences in ONE parallel batch of flat SQL queries.
 */
export async function getDmDirectoryForUser(viewer: SessionUser): Promise<{
  friends: FriendConversationSummary[];
  followBackCandidates: FollowBackCandidate[];
  totalUnread: number;
}> {
  const viewerClubIds = viewer.clubs.map((c) => c.clubId);

  const incomingCondition =
    viewer.playerProfileId && viewerClubIds.length > 0
      ? Prisma.sql`(f."playerProfileId" = ${viewer.playerProfileId} OR f."clubId" IN (${Prisma.join(viewerClubIds)}))`
      : viewer.playerProfileId
        ? Prisma.sql`f."playerProfileId" = ${viewer.playerProfileId}`
        : viewerClubIds.length > 0
          ? Prisma.sql`f."clubId" IN (${Prisma.join(viewerClubIds)})`
          : Prisma.sql`false`;

  const [outgoingRows, incomingRows, conversationRows] = await Promise.all([
    prisma.$queryRaw<RawOutgoingRow[]>`
      SELECT
        pp."userId" AS "targetUserId",
        tu."suspended" AS "targetSuspended",
        pp."displayName" AS "displayName",
        pp."primaryPosition" AS "badge",
        pp."region" AS "region",
        ('/players/' || pp."id") AS "href",
        pp."avatarUrl" AS "avatarUrl"
      FROM "Follow" f
      JOIN "PlayerProfile" pp ON pp."id" = f."playerProfileId"
      JOIN "User" tu ON tu."id" = pp."userId"
      WHERE f."followerUserId" = ${viewer.id} AND f."playerProfileId" IS NOT NULL

      UNION ALL

      SELECT
        cm."userId" AS "targetUserId",
        tu."suspended" AS "targetSuspended",
        c."name" AS "displayName",
        'Club' AS "badge",
        c."region" AS "region",
        ('/clubs/' || c."slug") AS "href",
        c."crestUrl" AS "avatarUrl"
      FROM "Follow" f
      JOIN "Club" c ON c."id" = f."clubId"
      JOIN "ClubMembership" cm ON cm."clubId" = c."id"
      JOIN "User" tu ON tu."id" = cm."userId"
      WHERE f."followerUserId" = ${viewer.id} AND f."clubId" IS NOT NULL
    `,
    prisma.$queryRaw<RawIncomingRow[]>`
      SELECT
        f."followerUserId",
        u."suspended",
        pp."id" AS "playerProfileId",
        pp."displayName" AS "displayName",
        pp."primaryPosition" AS "primaryPosition",
        pp."region" AS "playerRegion",
        pp."avatarUrl" AS "avatarUrl",
        c."slug" AS "clubSlug",
        c."name" AS "clubName",
        c."region" AS "clubRegion",
        c."crestUrl" AS "clubCrestUrl"
      FROM "Follow" f
      JOIN "User" u ON u."id" = f."followerUserId"
      LEFT JOIN "PlayerProfile" pp ON pp."userId" = u."id"
      LEFT JOIN LATERAL (
        SELECT cl."slug", cl."name", cl."region", cl."crestUrl"
        FROM "ClubMembership" cm
        JOIN "Club" cl ON cl."id" = cm."clubId"
        WHERE cm."userId" = u."id"
        ORDER BY cm."createdAt" ASC
        LIMIT 1
      ) c ON true
      WHERE ${incomingCondition}
    `,
    prisma.$queryRaw<RawConversationDirectoryRow[]>`
      SELECT
        conv."id" AS "conversationId",
        conv."lastMessageAt",
        cp."pinnedAt",
        cp."archivedAt",
        COALESCE(cp."muted", false) AS "muted",
        COALESCE(cp."markedUnread", false) AS "markedUnread",
        cp."clearedAt",
        peer."id" AS "peerUserId",
        peer."role" AS "peerRole",
        peer."suspended" AS "peerSuspended",
        pp."id" AS "playerProfileId",
        pp."displayName" AS "displayName",
        pp."primaryPosition" AS "primaryPosition",
        pp."region" AS "playerRegion",
        pp."avatarUrl" AS "avatarUrl",
        c."name" AS "clubName",
        c."slug" AS "clubSlug",
        c."crestUrl" AS "clubCrestUrl",
        c."region" AS "clubRegion",
        lm."body" AS "latestBody",
        lm."imageUrl" AS "latestImageUrl",
        lm."deletedAt" AS "latestDeletedAt",
        lm."createdAt" AS "latestCreatedAt",
        COALESCE(uc."cnt", 0) AS "unreadCount"
      FROM "Conversation" conv
      JOIN "User" peer ON peer."id" = CASE
        WHEN conv."userOneId" = ${viewer.id} THEN conv."userTwoId"
        ELSE conv."userOneId"
      END
      LEFT JOIN "ConversationPreference" cp
        ON cp."conversationId" = conv."id" AND cp."userId" = ${viewer.id}
      LEFT JOIN "PlayerProfile" pp ON pp."userId" = peer."id"
      LEFT JOIN LATERAL (
        SELECT cl."name", cl."slug", cl."crestUrl", cl."region"
        FROM "ClubMembership" cm
        JOIN "Club" cl ON cl."id" = cm."clubId"
        WHERE cm."userId" = peer."id"
        ORDER BY cm."createdAt" ASC
        LIMIT 1
      ) c ON true
      LEFT JOIN LATERAL (
        SELECT dm."body", dm."imageUrl", dm."deletedAt", dm."createdAt"
        FROM "DirectMessage" dm
        LEFT JOIN "DirectMessageUserState" mus
          ON mus."messageId" = dm."id" AND mus."userId" = ${viewer.id}
        WHERE dm."conversationId" = conv."id"
          AND mus."deletedForUserAt" IS NULL
          AND (cp."clearedAt" IS NULL OR dm."createdAt" > cp."clearedAt")
        ORDER BY dm."createdAt" DESC
        LIMIT 1
      ) lm ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS "cnt"
        FROM "DirectMessage" dm2
        LEFT JOIN "DirectMessageUserState" mus2
          ON mus2."messageId" = dm2."id" AND mus2."userId" = ${viewer.id}
        WHERE dm2."conversationId" = conv."id"
          AND dm2."recipientId" = ${viewer.id}
          AND dm2."readAt" IS NULL
          AND dm2."deletedAt" IS NULL
          AND mus2."deletedForUserAt" IS NULL
          AND (cp."clearedAt" IS NULL OR dm2."createdAt" > cp."clearedAt")
      ) uc ON true
      WHERE conv."userOneId" = ${viewer.id} OR conv."userTwoId" = ${viewer.id}
      ORDER BY cp."pinnedAt" DESC NULLS LAST, conv."lastMessageAt" DESC
    `,
  ]);

  const followerSet = new Set(incomingRows.map((f) => f.followerUserId));
  const entryMap = new Map<string, FriendConversationSummary>();
  const outgoingUserSet = new Set<string>();

  for (const row of outgoingRows) {
    outgoingUserSet.add(row.targetUserId);
    if (
      row.targetUserId !== viewer.id &&
      !row.targetSuspended &&
      followerSet.has(row.targetUserId)
    ) {
      entryMap.set(row.targetUserId, {
        friendUserId: row.targetUserId,
        displayName: row.displayName,
        badge: row.badge,
        region: row.region,
        href: row.href,
        avatarUrl: row.avatarUrl,
        isMutualFriend: true,
        conversationId: null,
        lastMessagePreview: null,
        lastMessageAt: null,
        unreadCount: 0,
        pinnedAt: null,
        archivedAt: null,
        muted: false,
        markedUnread: false,
        clearedAt: null,
      });
    }
  }

  for (const conv of conversationRows) {
    if (conv.peerSuspended) continue;

    const clearedAtIso = conv.clearedAt
      ? toDateRequired(conv.clearedAt).toISOString()
      : null;
    const hasLatest = Boolean(conv.latestCreatedAt);
    const preview = resolvePostClearMessagePreview({
      hasLatest,
      latestBody: conv.latestBody,
      latestImageUrl: conv.latestImageUrl,
      latestDeletedAt: conv.latestDeletedAt,
    });

    const existing = entryMap.get(conv.peerUserId);
    const identity = resolvePublicAuthorIdentity({
      role: conv.peerRole,
      playerProfile: conv.playerProfileId
        ? {
            id: conv.playerProfileId,
            displayName: conv.displayName ?? "Player",
            primaryPosition: conv.primaryPosition ?? "",
            avatarUrl: conv.avatarUrl,
          }
        : null,
      clubMemberships: conv.clubName
        ? [
            {
              club: {
                name: conv.clubName,
                slug: conv.clubSlug ?? "",
                crestUrl: conv.clubCrestUrl,
              },
            },
          ]
        : [],
    });

    const latestTs = conv.latestCreatedAt
      ? toDateRequired(conv.latestCreatedAt).toISOString()
      : clearedAtIso
        ? null
        : toDateRequired(conv.lastMessageAt).toISOString();

    entryMap.set(conv.peerUserId, {
      friendUserId: conv.peerUserId,
      displayName: existing?.displayName ?? identity.authorName,
      badge: existing?.badge ?? identity.authorBadge,
      region: existing?.region ?? conv.playerRegion ?? conv.clubRegion ?? null,
      href: existing?.href ?? identity.authorHref,
      avatarUrl: existing?.avatarUrl ?? identity.authorAvatarUrl,
      isMutualFriend: Boolean(existing?.isMutualFriend),
      conversationId: conv.conversationId,
      lastMessagePreview: preview,
      lastMessageAt: latestTs,
      unreadCount: Number(conv.unreadCount ?? 0),
      pinnedAt: conv.pinnedAt ? toDateRequired(conv.pinnedAt).toISOString() : null,
      archivedAt: conv.archivedAt ? toDateRequired(conv.archivedAt).toISOString() : null,
      muted: Boolean(conv.muted),
      markedUnread: Boolean(conv.markedUnread),
      clearedAt: clearedAtIso,
    });
  }

  const candidateMap = new Map<string, FollowBackCandidate>();
  for (const inc of incomingRows) {
    if (
      inc.followerUserId === viewer.id ||
      inc.suspended ||
      outgoingUserSet.has(inc.followerUserId) ||
      entryMap.has(inc.followerUserId) ||
      candidateMap.has(inc.followerUserId)
    ) {
      continue;
    }

    if (inc.playerProfileId) {
      candidateMap.set(inc.followerUserId, {
        userId: inc.followerUserId,
        displayName: inc.displayName ?? "Player",
        badge: inc.primaryPosition ?? "Player",
        region: inc.playerRegion,
        avatarUrl: inc.avatarUrl,
        followEndpoint: `/api/players/${inc.playerProfileId}/follow`,
      });
    } else if (inc.clubSlug && inc.clubName) {
      candidateMap.set(inc.followerUserId, {
        userId: inc.followerUserId,
        displayName: inc.clubName,
        badge: "Club",
        region: inc.clubRegion,
        avatarUrl: inc.clubCrestUrl,
        followEndpoint: `/api/clubs/${inc.clubSlug}/follow`,
      });
    }
  }

  const friends = sortDmConversationsForDirectory(Array.from(entryMap.values()));

  const totalUnread = friends.reduce(
    (sum, f) => sum + (f.archivedAt ? 0 : f.unreadCount || (f.markedUnread ? 1 : 0)),
    0
  );
  return {
    friends,
    followBackCandidates: Array.from(candidateMap.values()),
    totalUnread,
  };
}

interface RawStarredRow {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  body: string;
  imageUrl: string | null;
  starredAt: Date | string;
  createdAt: Date | string;
  peerUserId: string;
  peerRole: string;
  playerProfileId: string | null;
  displayName: string | null;
  primaryPosition: string | null;
  avatarUrl: string | null;
  clubName: string | null;
  clubSlug: string | null;
  clubCrestUrl: string | null;
}

/** Fetches all starred messages for a user across non-deleted, non-cleared chats. */
export async function getStarredMessagesForUser(
  viewerId: string
): Promise<StarredMessageItem[]> {
  const rows = await prisma.$queryRaw<RawStarredRow[]>`
    SELECT
      m."id",
      m."conversationId",
      m."senderId",
      m."recipientId",
      m."body",
      m."imageUrl",
      mus."starredAt",
      m."createdAt",
      peer."id" AS "peerUserId",
      peer."role" AS "peerRole",
      pp."id" AS "playerProfileId",
      pp."displayName" AS "displayName",
      pp."primaryPosition" AS "primaryPosition",
      pp."avatarUrl" AS "avatarUrl",
      c."name" AS "clubName",
      c."slug" AS "clubSlug",
      c."crestUrl" AS "clubCrestUrl"
    FROM "DirectMessageUserState" mus
    JOIN "DirectMessage" m ON m."id" = mus."messageId"
    JOIN "Conversation" conv ON conv."id" = m."conversationId"
    JOIN "User" peer ON peer."id" = CASE
      WHEN conv."userOneId" = ${viewerId} THEN conv."userTwoId"
      ELSE conv."userOneId"
    END
    LEFT JOIN "PlayerProfile" pp ON pp."userId" = peer."id"
    LEFT JOIN LATERAL (
      SELECT cl."name", cl."slug", cl."crestUrl"
      FROM "ClubMembership" cm
      JOIN "Club" cl ON cl."id" = cm."clubId"
      WHERE cm."userId" = peer."id"
      ORDER BY cm."createdAt" ASC
      LIMIT 1
    ) c ON true
    WHERE mus."userId" = ${viewerId}
      AND mus."starredAt" IS NOT NULL
      AND mus."deletedForUserAt" IS NULL
      AND m."deletedAt" IS NULL
      AND peer."suspended" = false
    ORDER BY mus."starredAt" DESC
    LIMIT 100
  `;

  return rows.map((row) => {
    const identity = resolvePublicAuthorIdentity({
      role: row.peerRole,
      playerProfile: row.playerProfileId
        ? {
            id: row.playerProfileId,
            displayName: row.displayName ?? "Player",
            primaryPosition: row.primaryPosition ?? "",
            avatarUrl: row.avatarUrl,
          }
        : null,
      clubMemberships: row.clubName
        ? [
            {
              club: {
                name: row.clubName,
                slug: row.clubSlug ?? "",
                crestUrl: row.clubCrestUrl,
              },
            },
          ]
        : [],
    });

    return {
      id: row.id,
      conversationId: row.conversationId,
      peerUserId: row.peerUserId,
      peerDisplayName: identity.authorName,
      peerBadge: identity.authorBadge,
      peerAvatarUrl: identity.authorAvatarUrl,
      isMine: row.senderId === viewerId,
      body: row.body,
      imageUrl: row.imageUrl,
      starredAt: toDateRequired(row.starredAt).toISOString(),
      createdAt: toDateRequired(row.createdAt).toISOString(),
    };
  });
}
