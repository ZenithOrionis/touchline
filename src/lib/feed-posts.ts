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

  const user = await prisma.user.findUnique({
    where: { id: viewer.id },
    select: {
      role: true,
      playerProfile: {
        select: { id: true, displayName: true, primaryPosition: true, avatarUrl: true },
      },
      clubMemberships: {
        take: 1,
        include: { club: { select: { name: true, slug: true, crestUrl: true } } },
      },
    },
  });

  if (!user) {
    return {
      authorName: "Touchline User",
      authorBadge: "Member",
      authorHref: null,
      authorAvatarUrl: null,
    };
  }

  return resolvePublicAuthorIdentity(user);
}

export async function fetchFeedPostsForUser(
  viewer: SessionUser,
  followedClubIds: string[],
  followedPlayerIds: string[] = []
): Promise<FeedPostItem[]> {
  const visiblePlayerCondition = { playerProfileId: { not: null } };
  const posts = await prisma.post.findMany({
    where: {
      author: { suspended: false },
      OR: [
        ...(followedClubIds.length > 0 ? [{ clubId: { in: followedClubIds } }] : []),
        ...(followedPlayerIds.length > 0
          ? [{ playerProfileId: { in: followedPlayerIds } }]
          : []),
        visiblePlayerCondition,
      ],
    },
    include: buildPostInclude(viewer.id),
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const items: FeedPostItem[] = [];
  for (const post of posts) {
    if (!isPostVisibleInFeed(post)) continue;
    items.push(serializeFeedPost(post, viewer));
  }

  return items;
}

/** Loads posts authored by a specific player profile (call after verifying profile access). */
export async function fetchPlayerProfilePosts(
  playerProfileId: string,
  viewer: SessionUser | null
): Promise<FeedPostItem[]> {
  const posts = await prisma.post.findMany({
    where: {
      playerProfileId,
      author: { suspended: false },
    },
    include: buildPostInclude(viewer?.id ?? null),
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return posts.map((post) => serializeFeedPost(post, viewer));
}

/** Loads posts authored by a specific club for the club page. */
export async function fetchClubProfilePosts(
  clubId: string,
  viewer: SessionUser | null
): Promise<FeedPostItem[]> {
  const posts = await prisma.post.findMany({
    where: {
      clubId,
      author: { suspended: false },
    },
    include: buildPostInclude(viewer?.id ?? null),
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  return posts.map((post) => serializeFeedPost(post, viewer));
}

/** Loads discoverable public adult players (never minors or the viewer themselves) for feed following. */
export async function fetchDiscoverAdultPlayers(
  viewer: SessionUser,
  followedPlayerIds: string[]
): Promise<DiscoverPlayerOption[]> {
  const adultCutoff = new Date();
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);

  const [profiles, incomingPlayerFollows] = await Promise.all([
    prisma.playerProfile.findMany({
      where: {
        userId: { not: viewer.id },
        user: {
          suspended: false,
          dateOfBirth: { lte: adultCutoff },
        },
      },
      include: {
        user: { select: { dateOfBirth: true } },
        _count: { select: { followers: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    viewer.playerProfileId
      ? prisma.follow.findMany({
          where: { playerProfileId: viewer.playerProfileId },
          select: { followerUserId: true },
        })
      : Promise.resolve([]),
  ]);

  const followedSet = new Set(followedPlayerIds);
  const viewerFollowerSet = new Set(incomingPlayerFollows.map((f) => f.followerUserId));

  return profiles
    .filter((p) => !isMinor(p.user.dateOfBirth))
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      userId: p.userId,
      displayName: p.displayName,
      primaryPosition: p.primaryPosition,
      region: p.region,
      avatarUrl: p.avatarUrl,
      followerCount: p._count.followers,
      isFollowing: followedSet.has(p.id),
      followsViewer: viewerFollowerSet.has(p.userId),
    }));
}
