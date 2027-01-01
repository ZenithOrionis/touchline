import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { SessionUser } from "./auth";
import { isMinor } from "./age";
import { viewerHasVerifiedClub } from "./safeguarding";

export interface FollowConnectionEntry {
  userId: string;
  displayName: string;
  badge: string;
  region: string | null;
  avatarUrl: string | null;
  href: string | null;
  followEndpoint: string | null;
  isFollowingByViewer: boolean;
  isMutualWithViewer: boolean;
  isSelf: boolean;
}

interface RawFollowerRow {
  userId: string;
  role: string;
  dateOfBirth: Date | string;
  suspended: boolean;
  playerProfileId: string | null;
  displayName: string | null;
  primaryPosition: string | null;
  playerRegion: string | null;
  avatarUrl: string | null;
  consentStatus: string | null;
  clubSlug: string | null;
  clubName: string | null;
  clubRegion: string | null;
  clubCrestUrl: string | null;
}

interface RawFollowingRow {
  targetUserId: string;
  targetDateOfBirth: Date | string;
  targetSuspended: boolean;
  playerProfileId: string | null;
  clubSlug: string | null;
  displayName: string;
  badge: string;
  region: string | null;
  avatarUrl: string | null;
  consentStatus: string | null;
  isClubTarget: boolean;
}

function toDate(val: Date | string): Date {
  return val instanceof Date ? val : new Date(val);
}

async function getViewerFollowSets(viewer: SessionUser | null) {
  if (!viewer) {
    return {
      viewerFollowingUsers: new Set<string>(),
      usersFollowingViewer: new Set<string>(),
    };
  }

  const viewerClubIds = viewer.clubs.map((c) => c.clubId);
  const incomingCondition =
    viewer.playerProfileId && viewerClubIds.length > 0
      ? Prisma.sql`(f."playerProfileId" = ${viewer.playerProfileId} OR f."clubId" IN (${Prisma.join(viewerClubIds)}))`
      : viewer.playerProfileId
        ? Prisma.sql`f."playerProfileId" = ${viewer.playerProfileId}`
        : viewerClubIds.length > 0
          ? Prisma.sql`f."clubId" IN (${Prisma.join(viewerClubIds)})`
          : Prisma.sql`false`;

  const [outRows, inRows] = await Promise.all([
    prisma.$queryRaw<{ targetUserId: string }[]>`
      SELECT pp."userId" AS "targetUserId"
      FROM "Follow" f
      JOIN "PlayerProfile" pp ON pp."id" = f."playerProfileId"
      WHERE f."followerUserId" = ${viewer.id} AND f."playerProfileId" IS NOT NULL

      UNION

      SELECT cm."userId" AS "targetUserId"
      FROM "Follow" f
      JOIN "ClubMembership" cm ON cm."clubId" = f."clubId"
      WHERE f."followerUserId" = ${viewer.id} AND f."clubId" IS NOT NULL
    `,
    prisma.$queryRaw<{ followerUserId: string }[]>`
      SELECT DISTINCT f."followerUserId"
      FROM "Follow" f
      WHERE ${incomingCondition}
    `,
  ]);

  return {
    viewerFollowingUsers: new Set(outRows.map((r) => r.targetUserId)),
    usersFollowingViewer: new Set(inRows.map((r) => r.followerUserId)),
  };
}

function serializeConnection(
  params: {
    userId: string;
    dateOfBirth: Date;
    suspended: boolean;
    playerProfileId: string | null;
    consentStatus: string | null;
    displayName: string;
    badge: string;
    region: string | null;
    avatarUrl: string | null;
    clubSlug: string | null;
    isClub: boolean;
  },
  viewer: SessionUser | null,
  viewerFollowingUsers: Set<string>,
  usersFollowingViewer: Set<string>
): FollowConnectionEntry | null {
  const isPlatformAdmin = viewer?.role === "PLATFORM_ADMIN";
  if (params.suspended && !isPlatformAdmin) return null;

  const minor = Boolean(params.playerProfileId) && isMinor(params.dateOfBirth);
  const isSelf = viewer?.id === params.userId;

  if (minor) {
    // Visitors cannot see minor entries anywhere
    if (!viewer) return null;

    const isLinkedGuardian =
      viewer.role === "GUARDIAN" &&
      viewer.linkedMinorUserIds.includes(params.userId);
    const approved = params.consentStatus === "APPROVED";

    if (!approved && !isSelf && !isLinkedGuardian && !isPlatformAdmin) {
      return null;
    }

    const canOpenProfile =
      isSelf || isLinkedGuardian || isPlatformAdmin || viewerHasVerifiedClub(viewer);

    const isFollowing = viewerFollowingUsers.has(params.userId);
    const followsBack = usersFollowingViewer.has(params.userId);

    return {
      userId: params.userId,
      displayName: params.displayName,
      badge: params.badge,
      region: params.region,
      avatarUrl: params.avatarUrl,
      href: canOpenProfile && params.playerProfileId ? `/players/${params.playerProfileId}` : null,
      followEndpoint:
        !isSelf && params.playerProfileId && (approved || followsBack)
          ? `/api/players/${params.playerProfileId}/follow`
          : null,
      isFollowingByViewer: isFollowing,
      isMutualWithViewer: isFollowing && followsBack,
      isSelf,
    };
  }

  const isFollowing = viewerFollowingUsers.has(params.userId);
  const followsBack = usersFollowingViewer.has(params.userId);

  return {
    userId: params.userId,
    displayName: params.displayName,
    badge: params.badge,
    region: params.region,
    avatarUrl: params.avatarUrl,
    href: params.isClub
      ? params.clubSlug
        ? `/clubs/${params.clubSlug}`
        : null
      : params.playerProfileId
        ? `/players/${params.playerProfileId}`
        : null,
    followEndpoint: isSelf
      ? null
      : params.isClub && params.clubSlug
        ? `/api/clubs/${params.clubSlug}/follow`
        : params.playerProfileId
          ? `/api/players/${params.playerProfileId}/follow`
          : null,
    isFollowingByViewer: isFollowing,
    isMutualWithViewer: isFollowing && followsBack,
    isSelf,
  };
}

function mapFollowers(
  rows: RawFollowerRow[],
  viewer: SessionUser | null,
  viewerFollowingUsers: Set<string>,
  usersFollowingViewer: Set<string>
): FollowConnectionEntry[] {
  const seen = new Set<string>();
  const results: FollowConnectionEntry[] = [];

  for (const row of rows) {
    if (seen.has(row.userId)) continue;
    seen.add(row.userId);

    const isClub = !row.playerProfileId && Boolean(row.clubSlug && row.clubName);
    const displayName = row.playerProfileId
      ? row.displayName ?? "Player"
      : row.clubName ?? (row.role === "GUARDIAN" ? "Guardian" : "Member");
    const badge = row.playerProfileId
      ? row.primaryPosition ?? "Player"
      : isClub
        ? "Club"
        : row.role === "GUARDIAN"
          ? "Guardian"
          : "Member";

    const entry = serializeConnection(
      {
        userId: row.userId,
        dateOfBirth: toDate(row.dateOfBirth),
        suspended: row.suspended,
        playerProfileId: row.playerProfileId,
        consentStatus: row.consentStatus,
        displayName,
        badge,
        region: row.playerProfileId ? row.playerRegion : row.clubRegion,
        avatarUrl: row.playerProfileId ? row.avatarUrl : row.clubCrestUrl,
        clubSlug: row.clubSlug,
        isClub,
      },
      viewer,
      viewerFollowingUsers,
      usersFollowingViewer
    );

    if (entry) results.push(entry);
  }

  return results;
}

function mapFollowing(
  rows: RawFollowingRow[],
  viewer: SessionUser | null,
  viewerFollowingUsers: Set<string>,
  usersFollowingViewer: Set<string>
): FollowConnectionEntry[] {
  const seen = new Set<string>();
  const results: FollowConnectionEntry[] = [];

  for (const row of rows) {
    const dedupeKey = `${row.isClubTarget ? "c" : "p"}:${row.targetUserId}:${row.clubSlug ?? row.playerProfileId ?? ""}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const entry = serializeConnection(
      {
        userId: row.targetUserId,
        dateOfBirth: toDate(row.targetDateOfBirth),
        suspended: row.targetSuspended,
        playerProfileId: row.playerProfileId,
        consentStatus: row.consentStatus,
        displayName: row.displayName,
        badge: row.badge,
        region: row.region,
        avatarUrl: row.avatarUrl,
        clubSlug: row.clubSlug,
        isClub: row.isClubTarget,
      },
      viewer,
      viewerFollowingUsers,
      usersFollowingViewer
    );

    if (entry) results.push(entry);
  }

  return results;
}

const FOLLOWING_SELECT_FOR_USERS = (userIds: string[]) =>
  userIds.length === 0
    ? Promise.resolve<RawFollowingRow[]>([])
    : prisma.$queryRaw<RawFollowingRow[]>`
        SELECT
          pp."userId" AS "targetUserId",
          tu."dateOfBirth" AS "targetDateOfBirth",
          tu."suspended" AS "targetSuspended",
          pp."id" AS "playerProfileId",
          NULL::text AS "clubSlug",
          pp."displayName" AS "displayName",
          pp."primaryPosition" AS "badge",
          pp."region" AS "region",
          pp."avatarUrl" AS "avatarUrl",
          pp."consentStatus" AS "consentStatus",
          false AS "isClubTarget"
        FROM "Follow" f
        JOIN "PlayerProfile" pp ON pp."id" = f."playerProfileId"
        JOIN "User" tu ON tu."id" = pp."userId"
        WHERE f."followerUserId" IN (${Prisma.join(userIds)}) AND f."playerProfileId" IS NOT NULL

        UNION ALL

        SELECT
          cm."userId" AS "targetUserId",
          tu."dateOfBirth" AS "targetDateOfBirth",
          tu."suspended" AS "targetSuspended",
          NULL::text AS "playerProfileId",
          c."slug" AS "clubSlug",
          c."name" AS "displayName",
          'Club' AS "badge",
          c."region" AS "region",
          c."crestUrl" AS "avatarUrl",
          NULL::text AS "consentStatus",
          true AS "isClubTarget"
        FROM "Follow" f
        JOIN "Club" c ON c."id" = f."clubId"
        JOIN "ClubMembership" cm ON cm."clubId" = c."id"
        JOIN "User" tu ON tu."id" = cm."userId"
        WHERE f."followerUserId" IN (${Prisma.join(userIds)}) AND f."clubId" IS NOT NULL
      `;

export async function getPlayerFollowConnections(
  playerProfileId: string,
  targetUserId: string,
  viewer: SessionUser | null
): Promise<{
  followers: FollowConnectionEntry[];
  following: FollowConnectionEntry[];
}> {
  const [followerRows, followingRows, viewerSets] = await Promise.all([
    prisma.$queryRaw<RawFollowerRow[]>`
      SELECT
        u."id" AS "userId",
        u."role" AS "role",
        u."dateOfBirth" AS "dateOfBirth",
        u."suspended" AS "suspended",
        pp."id" AS "playerProfileId",
        pp."displayName" AS "displayName",
        pp."primaryPosition" AS "primaryPosition",
        pp."region" AS "playerRegion",
        pp."avatarUrl" AS "avatarUrl",
        pp."consentStatus" AS "consentStatus",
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
      WHERE f."playerProfileId" = ${playerProfileId}
      ORDER BY f."createdAt" DESC
    `,
    FOLLOWING_SELECT_FOR_USERS([targetUserId]),
    getViewerFollowSets(viewer),
  ]);

  return {
    followers: mapFollowers(
      followerRows,
      viewer,
      viewerSets.viewerFollowingUsers,
      viewerSets.usersFollowingViewer
    ),
    following: mapFollowing(
      followingRows,
      viewer,
      viewerSets.viewerFollowingUsers,
      viewerSets.usersFollowingViewer
    ),
  };
}

export async function getClubFollowConnections(
  clubId: string,
  clubMemberUserIds: string[],
  viewer: SessionUser | null
): Promise<{
  followers: FollowConnectionEntry[];
  following: FollowConnectionEntry[];
}> {
  const [followerRows, followingRows, viewerSets] = await Promise.all([
    prisma.$queryRaw<RawFollowerRow[]>`
      SELECT
        u."id" AS "userId",
        u."role" AS "role",
        u."dateOfBirth" AS "dateOfBirth",
        u."suspended" AS "suspended",
        pp."id" AS "playerProfileId",
        pp."displayName" AS "displayName",
        pp."primaryPosition" AS "primaryPosition",
        pp."region" AS "playerRegion",
        pp."avatarUrl" AS "avatarUrl",
        pp."consentStatus" AS "consentStatus",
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
      WHERE f."clubId" = ${clubId}
      ORDER BY f."createdAt" DESC
    `,
    FOLLOWING_SELECT_FOR_USERS(clubMemberUserIds),
    getViewerFollowSets(viewer),
  ]);

  return {
    followers: mapFollowers(
      followerRows,
      viewer,
      viewerSets.viewerFollowingUsers,
      viewerSets.usersFollowingViewer
    ),
    following: mapFollowing(
      followingRows,
      viewer,
      viewerSets.viewerFollowingUsers,
      viewerSets.usersFollowingViewer
    ),
  };
}
