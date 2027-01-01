import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { isMinor } from "./age";
import { canDeleteFeedPost, canEditFeedPost } from "./permissions";
import type { SessionUser } from "./auth";

export interface FeedCommentItem {
  id: string;
  body: string;
  createdAt: string;
  authorName: string;
  authorBadge: string;
  authorHref: string | null;
  authorAvatarUrl: string | null;
  canDelete: boolean;
}

export interface FeedPostItem {
  id: string;
  body: string;
  imageUrl: string | null;
  videoUrl: string | null;
  createdAt: string;
  isClub: boolean;
  authorClubId: string | null;
  authorPlayerProfileId: string | null;
  authorName: string;
  authorBadge: string;
  authorHref: string | null;
  authorAvatarUrl: string | null;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  comments: FeedCommentItem[];
  canEdit: boolean;
  canDelete: boolean;
}

export interface ViewerAuthorIdentity {
  authorName: string;
  authorBadge: string;
  authorHref: string | null;
  authorAvatarUrl: string | null;
}

export interface DiscoverPlayerOption {
  id: string;
  userId: string;
  displayName: string;
  primaryPosition: string;
  region: string;
  avatarUrl: string | null;
  followerCount: number;
  isFollowing: boolean;
  followsViewer: boolean;
}

export interface SuggestedClubOption {
  id: string;
  slug: string;
  name: string;
  region: string;
  followerCount: number;
  isFollowing: boolean;
}

export const COMMENT_USER_INCLUDE = {
  user: {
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
          avatarUrl: true,
        },
      },
      clubMemberships: {
        take: 1,
        include: {
          club: {
            select: { name: true, slug: true, crestUrl: true },
          },
        },
      },
    },
  },
} as const;

export function buildPostInclude(viewerId: string | null) {
  return {
    author: { select: { suspended: true } },
    club: { select: { id: true, name: true, slug: true, crestUrl: true } },
    playerProfile: {
      include: { user: { select: { dateOfBirth: true } } },
    },
    _count: { select: { likes: true, comments: true } },
    likes: {
      where: { userId: viewerId ?? "__none__" },
      select: { id: true },
    },
    comments: {
      include: COMMENT_USER_INCLUDE,
      orderBy: { createdAt: "asc" as const },
      take: 25,
    },
  };
}

export function resolvePublicAuthorIdentity(user: {
  role: string;
  playerProfile: {
    id: string;
    displayName: string;
    primaryPosition: string;
    avatarUrl: string | null;
  } | null;
  clubMemberships: Array<{
    club: { name: string; slug: string; crestUrl: string | null };
  }>;
}): ViewerAuthorIdentity {
  const club = user.clubMemberships[0]?.club;
  if (user.role === "CLUB_ADMIN" && club) {
    return {
      authorName: club.name,
      authorBadge: "Club",
      authorHref: `/clubs/${club.slug}`,
      authorAvatarUrl: club.crestUrl,
    };
  }

  if (user.role === "PLAYER" && user.playerProfile) {
    const p = user.playerProfile;
    return {
      authorName: p.displayName,
      authorBadge: p.primaryPosition,
      authorHref: `/players/${p.id}`,
      authorAvatarUrl: p.avatarUrl,
    };
  }

  if (user.role === "PLATFORM_ADMIN") {
    return {
      authorName: "Touchline Admin",
      authorBadge: "Admin",
      authorHref: null,
      authorAvatarUrl: null,
    };
  }

  return {
    authorName: "Parent / Guardian",
    authorBadge: "Guardian",
    authorHref: null,
    authorAvatarUrl: null,
  };
}

export function serializeComment(
  comment: {
    id: string;
    body: string;
    createdAt: Date;
    user: {
      id: string;
      role: string;
      dateOfBirth: Date;
      suspended: boolean;
      playerProfile: {
        id: string;
        displayName: string;
        primaryPosition: string;
        avatarUrl: string | null;
      } | null;
      clubMemberships: Array<{
        club: { name: string; slug: string; crestUrl: string | null };
      }>;
    };
  },
  viewer: SessionUser | null
): FeedCommentItem | null {
  if (comment.user.suspended || isMinor(comment.user.dateOfBirth)) {
    return null;
  }

  const identity = resolvePublicAuthorIdentity(comment.user);
  return {
    id: comment.id,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    ...identity,
    canDelete: Boolean(
      viewer && (viewer.id === comment.user.id || viewer.role === "PLATFORM_ADMIN")
    ),
  };
}

/** Checks whether a post may be surfaced in the public/feed surface under safeguarding rules. */
export function isPostVisibleInFeed(post: {
  clubId: string | null;
  author: { suspended: boolean };
  playerProfile: { user: { dateOfBirth: Date } } | null;
}): boolean {
  if (post.author.suspended) return false;
  if (post.clubId) return true;
  if (post.playerProfile) {
    return !isMinor(post.playerProfile.user.dateOfBirth);
  }
  return false;
}

export async function loadVisibleFeedPost(postId: string) {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      author: { select: { suspended: true } },
      playerProfile: {
        include: { user: { select: { dateOfBirth: true } } },
      },
    },
  });

  if (!post || !isPostVisibleInFeed(post)) {
    return null;
  }

  return post;
}

export function serializeFeedPost(
  post: {
    id: string;
    authorUserId: string;
    body: string;
    imageUrl: string | null;
    videoUrl: string | null;
    createdAt: Date;
    clubId: string | null;
    playerProfileId: string | null;
    club: { id: string; name: string; slug: string; crestUrl: string | null } | null;
    playerProfile: {
      id: string;
      displayName: string;
      primaryPosition: string;
      avatarUrl: string | null;
      user: { dateOfBirth: Date };
    } | null;
    _count: { likes: number; comments: number };
    likes: Array<{ id: string }>;
    comments: Array<{
      id: string;
      body: string;
      createdAt: Date;
      user: {
        id: string;
        role: string;
        dateOfBirth: Date;
        suspended: boolean;
        playerProfile: {
          id: string;
          displayName: string;
          primaryPosition: string;
          avatarUrl: string | null;
        } | null;
        clubMemberships: Array<{
          club: { name: string; slug: string; crestUrl: string | null };
        }>;
      };
    }>;
  },
  viewer: SessionUser | null
): FeedPostItem {
  const isClub = Boolean(post.club);
  const comments = post.comments
    .map((c) => serializeComment(c, viewer))
    .filter((c): c is FeedCommentItem => c !== null);

  return {
    id: post.id,
    body: post.body,
    imageUrl: post.imageUrl,
    videoUrl: post.videoUrl,
    createdAt: post.createdAt.toISOString(),
    isClub,
    authorClubId: post.clubId,
    authorPlayerProfileId: post.playerProfileId,
    authorName: isClub
      ? post.club?.name ?? "Club"
      : post.playerProfile?.displayName ?? "Player",
    authorBadge: isClub
      ? "Followed Club"
      : post.playerProfile?.primaryPosition ?? "Player",
    authorHref:
      isClub && post.club
        ? `/clubs/${post.club.slug}`
        : post.playerProfile
          ? `/players/${post.playerProfile.id}`
          : null,
    authorAvatarUrl: post.club?.crestUrl ?? post.playerProfile?.avatarUrl ?? null,
    likeCount: post._count.likes,
    likedByMe: Boolean(viewer && post.likes.length > 0),
    commentCount: comments.length,
    comments,
    canEdit: canEditFeedPost(viewer, {
      authorUserId: post.authorUserId,
      clubId: post.clubId,
    }).allowed,
    canDelete: canDeleteFeedPost(viewer, {
      authorUserId: post.authorUserId,
      clubId: post.clubId,
    }).allowed,
  };
}

/** Resolves viewer author identity directly from SessionUser in 0 DB round-trips. */
export async function getViewerAuthorIdentity(
  viewer: SessionUser | null
): Promise<ViewerAuthorIdentity> {
  if (!viewer) {
    return {
      authorName: "Visitor",
      authorBadge: "Visitor",
      authorHref: null,
      authorAvatarUrl: null,
    };
  }

  return resolvePublicAuthorIdentity({
    role: viewer.role,
    playerProfile: viewer.playerProfileId
      ? {
          id: viewer.playerProfileId,
          displayName: viewer.playerDisplayName ?? "Player",
          primaryPosition: viewer.playerPrimaryPosition ?? "Player",
          avatarUrl: viewer.playerAvatarUrl ?? null,
        }
      : null,
    clubMemberships: viewer.clubs.map((c) => ({
      club: {
        name: c.clubName,
        slug: c.clubSlug,
        crestUrl: c.clubCrestUrl ?? null,
      },
    })),
  });
}

interface RawCommentJson {
  id: string;
  body: string;
  createdAt: string;
  userId: string;
  userRole: string;
  userDob: string;
  userSuspended: boolean;
  playerProfileId: string | null;
  playerDisplayName: string | null;
  playerPrimaryPosition: string | null;
  playerAvatarUrl: string | null;
  clubName: string | null;
  clubSlug: string | null;
  clubCrestUrl: string | null;
}

interface RawFeedPostRow {
  id: string;
  authorUserId: string;
  body: string;
  imageUrl: string | null;
  videoUrl: string | null;
  createdAt: Date | string;
  clubId: string | null;
  playerProfileId: string | null;
  authorSuspended: boolean;
  clubName: string | null;
  clubSlug: string | null;
  clubCrestUrl: string | null;
  playerDisplayName: string | null;
  playerPrimaryPosition: string | null;
  playerAvatarUrl: string | null;
  playerDob: Date | string | null;
  likeCount: number | bigint;
  likedByMe: boolean;
  commentsJson: RawCommentJson[] | string;
}

function toDate(val: Date | string): Date {
  return val instanceof Date ? val : new Date(val);
}

/** Fetches feed/profile posts + comments + likes in 1 flat SQL round-trip. */
async function fetchPostsBySql(
  viewer: SessionUser | null,
  whereSql: Prisma.Sql,
  limit: number
): Promise<FeedPostItem[]> {
  const viewerId = viewer?.id ?? "__none__";

  const rows = await prisma.$queryRaw<RawFeedPostRow[]>`
    SELECT
      p."id",
      p."authorUserId",
      p."body",
      p."imageUrl",
      p."videoUrl",
      p."createdAt",
      p."clubId",
      p."playerProfileId",
      au."suspended" AS "authorSuspended",
      c."name" AS "clubName",
      c."slug" AS "clubSlug",
      c."crestUrl" AS "clubCrestUrl",
      pp."displayName" AS "playerDisplayName",
      pp."primaryPosition" AS "playerPrimaryPosition",
      pp."avatarUrl" AS "playerAvatarUrl",
      ppu."dateOfBirth" AS "playerDob",
      (SELECT COUNT(*) FROM "PostLike" pl WHERE pl."postId" = p."id") AS "likeCount",
      EXISTS (
        SELECT 1 FROM "PostLike" pl2
        WHERE pl2."postId" = p."id" AND pl2."userId" = ${viewerId}
      ) AS "likedByMe",
      COALESCE(cmts."commentsJson", '[]'::json) AS "commentsJson"
    FROM "Post" p
    JOIN "User" au ON au."id" = p."authorUserId"
    LEFT JOIN "Club" c ON c."id" = p."clubId"
    LEFT JOIN "PlayerProfile" pp ON pp."id" = p."playerProfileId"
    LEFT JOIN "User" ppu ON ppu."id" = pp."userId"
    LEFT JOIN LATERAL (
      SELECT json_agg(
        json_build_object(
          'id', sub."id",
          'body', sub."body",
          'createdAt', sub."createdAt",
          'userId', sub."userId",
          'userRole', sub."userRole",
          'userDob', sub."userDob",
          'userSuspended', sub."userSuspended",
          'playerProfileId', sub."playerProfileId",
          'playerDisplayName', sub."playerDisplayName",
          'playerPrimaryPosition', sub."playerPrimaryPosition",
          'playerAvatarUrl', sub."playerAvatarUrl",
          'clubName', sub."clubName",
          'clubSlug', sub."clubSlug",
          'clubCrestUrl', sub."clubCrestUrl"
        )
        ORDER BY sub."createdAt" ASC
      ) AS "commentsJson"
      FROM (
        SELECT
          pc."id",
          pc."body",
          pc."createdAt",
          cu."id" AS "userId",
          cu."role" AS "userRole",
          cu."dateOfBirth" AS "userDob",
          cu."suspended" AS "userSuspended",
          cpp."id" AS "playerProfileId",
          cpp."displayName" AS "playerDisplayName",
          cpp."primaryPosition" AS "playerPrimaryPosition",
          cpp."avatarUrl" AS "playerAvatarUrl",
          cc."name" AS "clubName",
          cc."slug" AS "clubSlug",
          cc."crestUrl" AS "clubCrestUrl"
        FROM "PostComment" pc
        JOIN "User" cu ON cu."id" = pc."userId"
        LEFT JOIN "PlayerProfile" cpp ON cpp."userId" = cu."id"
        LEFT JOIN LATERAL (
          SELECT cl."name", cl."slug", cl."crestUrl"
          FROM "ClubMembership" cm
          JOIN "Club" cl ON cl."id" = cm."clubId"
          WHERE cm."userId" = cu."id"
          ORDER BY cm."createdAt" ASC
          LIMIT 1
        ) cc ON true
        WHERE pc."postId" = p."id"
        ORDER BY pc."createdAt" ASC
        LIMIT 25
      ) sub
    ) cmts ON true
    WHERE au."suspended" = false AND ${whereSql}
    ORDER BY p."createdAt" DESC
    LIMIT ${limit}
  `;

  const items: FeedPostItem[] = [];
  for (const row of rows) {
    const visible = isPostVisibleInFeed({
      clubId: row.clubId,
      author: { suspended: row.authorSuspended },
      playerProfile: row.playerDob
        ? { user: { dateOfBirth: toDate(row.playerDob) } }
        : null,
    });
    if (!visible) continue;

    const rawComments =
      typeof row.commentsJson === "string"
        ? (JSON.parse(row.commentsJson) as RawCommentJson[])
        : row.commentsJson;

    const comments = (rawComments ?? [])
      .map((c) =>
        serializeComment(
          {
            id: c.id,
            body: c.body,
            createdAt: toDate(c.createdAt),
            user: {
              id: c.userId,
              role: c.userRole,
              dateOfBirth: toDate(c.userDob),
              suspended: c.userSuspended,
              playerProfile: c.playerProfileId
                ? {
                    id: c.playerProfileId,
                    displayName: c.playerDisplayName ?? "Player",
                    primaryPosition: c.playerPrimaryPosition ?? "",
                    avatarUrl: c.playerAvatarUrl,
                  }
                : null,
              clubMemberships: c.clubName
                ? [
                    {
                      club: {
                        name: c.clubName,
                        slug: c.clubSlug ?? "",
                        crestUrl: c.clubCrestUrl,
                      },
                    },
                  ]
                : [],
            },
          },
          viewer
        )
      )
      .filter((c): c is FeedCommentItem => c !== null);

    const isClub = Boolean(row.clubId && row.clubName);
    items.push({
      id: row.id,
      body: row.body,
      imageUrl: row.imageUrl,
      videoUrl: row.videoUrl,
      createdAt: toDate(row.createdAt).toISOString(),
      isClub,
      authorClubId: row.clubId,
      authorPlayerProfileId: row.playerProfileId,
      authorName: isClub
        ? row.clubName ?? "Club"
        : row.playerDisplayName ?? "Player",
      authorBadge: isClub
        ? "Followed Club"
        : row.playerPrimaryPosition ?? "Player",
      authorHref:
        isClub && row.clubSlug
          ? `/clubs/${row.clubSlug}`
          : row.playerProfileId
            ? `/players/${row.playerProfileId}`
            : null,
      authorAvatarUrl: row.clubCrestUrl ?? row.playerAvatarUrl ?? null,
      likeCount: Number(row.likeCount ?? 0),
      likedByMe: Boolean(viewer && row.likedByMe),
      commentCount: comments.length,
      comments,
      canEdit: canEditFeedPost(viewer, {
        authorUserId: row.authorUserId,
        clubId: row.clubId,
      }).allowed,
      canDelete: canDeleteFeedPost(viewer, {
        authorUserId: row.authorUserId,
        clubId: row.clubId,
      }).allowed,
    });
  }

  return items;
}

export async function fetchFeedPostsForUser(
  viewer: SessionUser,
  followedClubIds?: string[],
  followedPlayerIds?: string[]
): Promise<FeedPostItem[]> {
  const adultCutoff = new Date();
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);

  if (followedClubIds || followedPlayerIds) {
    const clubList = followedClubIds ?? [];
    const playerList = followedPlayerIds ?? [];
    const whereSql =
      clubList.length > 0 && playerList.length > 0
        ? Prisma.sql`(p."clubId" IN (${Prisma.join(clubList)}) OR p."playerProfileId" IN (${Prisma.join(playerList)}) OR (p."playerProfileId" IS NOT NULL AND ppu."dateOfBirth" <= ${adultCutoff}))`
        : clubList.length > 0
          ? Prisma.sql`(p."clubId" IN (${Prisma.join(clubList)}) OR (p."playerProfileId" IS NOT NULL AND ppu."dateOfBirth" <= ${adultCutoff}))`
          : Prisma.sql`(p."playerProfileId" IS NOT NULL AND ppu."dateOfBirth" <= ${adultCutoff})`;

    return fetchPostsBySql(viewer, whereSql, 50);
  }

  // Single-step SQL directly checks viewer's followed clubs without waiting on a prior follow query
  const whereSql = Prisma.sql`(
    p."clubId" IN (
      SELECT f."clubId" FROM "Follow" f
      WHERE f."followerUserId" = ${viewer.id} AND f."clubId" IS NOT NULL
    )
    OR (p."playerProfileId" IS NOT NULL AND ppu."dateOfBirth" <= ${adultCutoff})
  )`;

  return fetchPostsBySql(viewer, whereSql, 50);
}

/** Loads posts authored by a specific player profile (call after verifying profile access). */
export async function fetchPlayerProfilePosts(
  playerProfileId: string,
  viewer: SessionUser | null
): Promise<FeedPostItem[]> {
  return fetchPostsBySql(
    viewer,
    Prisma.sql`p."playerProfileId" = ${playerProfileId}`,
    30
  );
}

/** Loads posts authored by a specific club for the club page. */
export async function fetchClubProfilePosts(
  clubId: string,
  viewer: SessionUser | null
): Promise<FeedPostItem[]> {
  return fetchPostsBySql(viewer, Prisma.sql`p."clubId" = ${clubId}`, 25);
}

interface RawDiscoverPlayerRow {
  id: string;
  userId: string;
  displayName: string;
  primaryPosition: string;
  region: string;
  avatarUrl: string | null;
  followerCount: number | bigint;
  isFollowing: boolean;
  followsViewer: boolean;
}

/** Loads discoverable public adult players in 1 flat SQL query (no N+1 or sequential wait). */
export async function fetchDiscoverAdultPlayers(
  viewer: SessionUser,
  followedPlayerIds?: string[]
): Promise<DiscoverPlayerOption[]> {
  const adultCutoff = new Date();
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);
  const viewerProfileId = viewer.playerProfileId ?? "__none__";

  const rows = await prisma.$queryRaw<RawDiscoverPlayerRow[]>`
    SELECT
      pp."id",
      pp."userId",
      pp."displayName",
      pp."primaryPosition",
      pp."region",
      pp."avatarUrl",
      (SELECT COUNT(*) FROM "Follow" f_cnt WHERE f_cnt."playerProfileId" = pp."id") AS "followerCount",
      EXISTS (
        SELECT 1 FROM "Follow" f_out
        WHERE f_out."followerUserId" = ${viewer.id} AND f_out."playerProfileId" = pp."id"
      ) AS "isFollowing",
      EXISTS (
        SELECT 1 FROM "Follow" f_in
        WHERE f_in."followerUserId" = pp."userId" AND f_in."playerProfileId" = ${viewerProfileId}
      ) AS "followsViewer"
    FROM "PlayerProfile" pp
    JOIN "User" u ON u."id" = pp."userId"
    WHERE pp."userId" <> ${viewer.id}
      AND u."suspended" = false
      AND u."dateOfBirth" <= ${adultCutoff}
    ORDER BY pp."updatedAt" DESC
    LIMIT 8
  `;

  const followedSet = followedPlayerIds ? new Set(followedPlayerIds) : null;
  return rows.map((p) => ({
    id: p.id,
    userId: p.userId,
    displayName: p.displayName,
    primaryPosition: p.primaryPosition,
    region: p.region,
    avatarUrl: p.avatarUrl,
    followerCount: Number(p.followerCount ?? 0),
    isFollowing: followedSet ? followedSet.has(p.id) : Boolean(p.isFollowing),
    followsViewer: Boolean(p.followsViewer),
  }));
}
