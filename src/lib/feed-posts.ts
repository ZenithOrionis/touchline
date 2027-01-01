import { prisma } from "./db";
import { isMinor } from "./age";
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
  authorName: string;
  authorBadge: string;
  authorHref: string | null;
  authorAvatarUrl: string | null;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  comments: FeedCommentItem[];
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

  const canDelete = Boolean(
    viewer && (viewer.id === comment.user.id || viewer.role === "PLATFORM_ADMIN")
  );

  const club = comment.user.clubMemberships[0]?.club;
  if (comment.user.role === "CLUB_ADMIN" && club) {
    return {
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      authorName: club.name,
      authorBadge: "Club",
      authorHref: `/clubs/${club.slug}`,
      authorAvatarUrl: club.crestUrl,
      canDelete,
    };
  }

  if (comment.user.role === "PLAYER" && comment.user.playerProfile) {
    const p = comment.user.playerProfile;
    return {
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      authorName: p.displayName,
      authorBadge: p.primaryPosition,
      authorHref: `/players/${p.id}`,
      authorAvatarUrl: p.avatarUrl,
      canDelete,
    };
  }

  if (comment.user.role === "PLATFORM_ADMIN") {
    return {
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      authorName: "Touchline Admin",
      authorBadge: "Admin",
      authorHref: null,
      authorAvatarUrl: null,
      canDelete,
    };
  }

  // Guardian accounts never expose personal details on public threads
  return {
    id: comment.id,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    authorName: "Parent / Guardian",
    authorBadge: "Guardian",
    authorHref: null,
    authorAvatarUrl: null,
    canDelete,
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

export async function fetchFeedPostsForUser(
  viewer: SessionUser,
  followedClubIds: string[]
): Promise<FeedPostItem[]> {
  const posts = await prisma.post.findMany({
    where: {
      author: { suspended: false },
      OR: [
        ...(followedClubIds.length > 0 ? [{ clubId: { in: followedClubIds } }] : []),
        { playerProfileId: { not: null } },
      ],
    },
    include: {
      author: { select: { suspended: true } },
      club: { select: { id: true, name: true, slug: true, crestUrl: true } },
      playerProfile: {
        include: { user: { select: { dateOfBirth: true } } },
      },
      _count: { select: { likes: true, comments: true } },
      likes: {
        where: { userId: viewer.id },
        select: { id: true },
      },
      comments: {
        include: COMMENT_USER_INCLUDE,
        orderBy: { createdAt: "asc" },
        take: 25,
      },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  const items: FeedPostItem[] = [];
  for (const post of posts) {
    if (!isPostVisibleInFeed(post)) continue;
    const isClub = Boolean(post.club);
    const comments = post.comments
      .map((c) => serializeComment(c, viewer))
      .filter((c): c is FeedCommentItem => c !== null);

    items.push({
      id: post.id,
      body: post.body,
      imageUrl: post.imageUrl,
      videoUrl: post.videoUrl,
      createdAt: post.createdAt.toISOString(),
      isClub,
      authorName: isClub
        ? post.club?.name ?? "Club"
        : post.playerProfile?.displayName ?? "Player",
      authorBadge: isClub
        ? "Followed Club"
        : post.playerProfile?.primaryPosition ?? "Player",
      authorHref: isClub && post.club
        ? `/clubs/${post.club.slug}`
        : post.playerProfile
          ? `/players/${post.playerProfile.id}`
          : null,
      authorAvatarUrl: post.club?.crestUrl ?? post.playerProfile?.avatarUrl ?? null,
      likeCount: post._count.likes,
      likedByMe: post.likes.length > 0,
      commentCount: comments.length,
      comments,
    });
  }

  return items;
}
