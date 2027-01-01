import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCommentOnFeedPost, canPublishFeedPost } from "@/lib/permissions";
import {
  fetchDiscoverAdultPlayers,
  fetchFeedPostsForUser,
  getViewerAuthorIdentity,
} from "@/lib/feed-posts";
import { FeedClient } from "@/components/feed/FeedClient";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const follows = await prisma.follow.findMany({
    where: { followerUserId: user.id },
    select: { clubId: true, playerProfileId: true },
  });
  const followedClubIds = follows
    .map((f) => f.clubId)
    .filter((id): id is string => Boolean(id));
  const followedPlayerIds = follows
    .map((f) => f.playerProfileId)
    .filter((id): id is string => Boolean(id));

  const [visiblePosts, discoverPlayers, viewerIdentity, rawClubs] = await Promise.all([
    fetchFeedPostsForUser(user, followedClubIds, followedPlayerIds),
    fetchDiscoverAdultPlayers(user, followedPlayerIds),
    getViewerAuthorIdentity(user),
    prisma.club.findMany({
      where: { verificationStatus: "VERIFIED" },
      include: { _count: { select: { followers: true } } },
      orderBy: { name: "asc" },
      take: 6,
    }),
  ]);

  const followedClubSet = new Set(followedClubIds);
  const suggestedClubs = rawClubs.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    region: c.region,
    followerCount: c._count.followers,
    isFollowing: followedClubSet.has(c.id),
  }));

  const canPost = canPublishFeedPost(user).allowed;
  const canComment = canCommentOnFeedPost(user).allowed;
  const composerLabel =
    user.role === "CLUB_ADMIN"
      ? user.clubs[0]?.clubName ?? "Club"
      : "Yourself";

  return (
    <FeedClient
      initialPosts={visiblePosts}
      initialFollowedClubIds={followedClubIds}
      initialFollowedPlayerIds={followedPlayerIds}
      discoverPlayers={discoverPlayers}
      suggestedClubs={suggestedClubs}
      canPost={canPost}
      canComment={canComment}
      isMinorPlayer={user.role === "PLAYER" && !canPost}
      composerLabel={composerLabel}
      viewerIdentity={viewerIdentity}
      viewerPlayerProfileId={user.playerProfileId}
    />
  );
}
