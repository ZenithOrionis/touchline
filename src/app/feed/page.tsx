import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCommentOnFeedPost, canPublishFeedPost } from "@/lib/permissions";
import { fetchFeedPostsForUser } from "@/lib/feed-posts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PostComposerClient } from "@/components/feed/PostComposerClient";
import { FeedPostCard } from "@/components/feed/FeedPostCard";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const follows = await prisma.follow.findMany({
    where: { followerUserId: user.id },
    select: { clubId: true },
  });
  const followedClubIds = follows
    .map((f) => f.clubId)
    .filter((id): id is string => Boolean(id));

  const [visiblePosts, suggestedClubs] = await Promise.all([
    fetchFeedPostsForUser(user, followedClubIds),
    prisma.club.findMany({
      where: { verificationStatus: "VERIFIED" },
      orderBy: { name: "asc" },
      take: 5,
    }),
  ]);

  const canPost = canPublishFeedPost(user);
  const canComment = canCommentOnFeedPost(user).allowed;
  const composerLabel =
    user.role === "CLUB_ADMIN"
      ? user.clubs[0]?.clubName ?? "Club"
      : "Yourself";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
              Chronological Feed · Newest First
            </p>
            <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
              Touchline Feed
            </h1>
            <p className="text-sm text-muted-foreground">
              Updates from clubs you follow and public adult players. No ranking algorithm.
            </p>
          </div>

          {canPost.allowed ? (
            <PostComposerClient label={composerLabel} />
          ) : (
            user.role === "PLAYER" && (
              <div className="rounded-lg border border-pitch-900/15 bg-pitch-50 px-4 py-3 text-xs text-pitch-900">
                <strong>Youth Safeguarding:</strong> Under-18 players can read followed club updates and add achievements on their own Scouting Card, but cannot publish public feed posts.
              </div>
            )
          )}

          {visiblePosts.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No updates yet. Follow verified clubs to see their announcements and trials here.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {visiblePosts.map((post) => (
                <FeedPostCard key={post.id} post={post} canComment={canComment} />
              ))}
            </div>
          )}
        </div>

        {/* Sidebar: Clubs to follow */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl uppercase text-pitch-900">
                Clubs on Touchline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {suggestedClubs.map((c) => {
                const following = followedClubIds.includes(c.id);
                return (
                  <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <Link
                        href={`/clubs/${c.slug}`}
                        className="truncate font-semibold text-pitch-900 hover:underline block"
                      >
                        {c.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{c.region}</p>
                    </div>
                    <Badge variant={following ? "success" : "outline"}>
                      {following ? "Following" : "View"}
                    </Badge>
                  </div>
                );
              })}
              <Link
                href="/clubs"
                className="block pt-2 text-xs font-semibold text-pitch-800 underline"
              >
                Browse all clubs →
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
