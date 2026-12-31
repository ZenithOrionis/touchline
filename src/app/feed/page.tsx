import Link from "next/link";
import { redirect } from "next/navigation";
import { Video } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isMinor } from "@/lib/age";
import { canPublishFeedPost } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PostComposerClient } from "@/components/feed/PostComposerClient";
import { ReportDialog } from "@/components/shared/ReportDialog";
import { formatDateShort } from "@/lib/utils";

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

  const [posts, suggestedClubs] = await Promise.all([
    prisma.post.findMany({
      where: {
        OR: [
          ...(followedClubIds.length > 0 ? [{ clubId: { in: followedClubIds } }] : []),
          { playerProfileId: { not: null }, author: { suspended: false } },
        ],
      },
      include: {
        club: { select: { id: true, name: true, slug: true, crestUrl: true } },
        playerProfile: {
          include: {
            user: { select: { dateOfBirth: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.club.findMany({
      where: { verificationStatus: "VERIFIED" },
      orderBy: { name: "asc" },
      take: 5,
    }),
  ]);

  // Safeguarding: only posts from followed clubs and public adult players, newest first
  const visiblePosts = posts.filter((p) => {
    if (p.clubId) return true;
    if (p.playerProfile) {
      return !isMinor(p.playerProfile.user.dateOfBirth);
    }
    return false;
  });

  const canPost = canPublishFeedPost(user);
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
              {visiblePosts.map((post) => {
                const isClub = Boolean(post.club);
                return (
                  <Card key={post.id}>
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          {(post.club?.crestUrl || post.playerProfile?.avatarUrl) && (
                            <img
                              src={post.club?.crestUrl ?? post.playerProfile?.avatarUrl ?? ""}
                              alt=""
                              className="h-10 w-10 rounded-lg border object-cover"
                            />
                          )}
                          <div>
                            {isClub && post.club ? (
                              <Link
                                href={`/clubs/${post.club.slug}`}
                                className="font-display text-lg font-bold text-pitch-900 hover:underline"
                              >
                                {post.club.name}
                              </Link>
                            ) : post.playerProfile ? (
                              <Link
                                href={`/players/${post.playerProfile.id}`}
                                className="font-display text-lg font-bold text-pitch-900 hover:underline"
                              >
                                {post.playerProfile.displayName}
                              </Link>
                            ) : null}
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Badge variant={isClub ? "success" : "secondary"}>
                                {isClub ? "Followed Club" : post.playerProfile?.primaryPosition ?? "Player"}
                              </Badge>
                              <span>{formatDateShort(post.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <ReportDialog
                          targetType="POST"
                          targetId={post.id}
                          targetLabel="post"
                          isAuthenticated
                          compact
                        />
                      </div>

                      <p className="text-sm leading-relaxed text-foreground">{post.body}</p>

                      {post.imageUrl && (
                        <img
                          src={post.imageUrl}
                          alt="Post attachment"
                          className="max-h-80 w-full rounded-md border object-cover"
                        />
                      )}

                      {post.videoUrl && (
                        <a
                          href={post.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-pitch-800 underline"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Watch linked video
                        </a>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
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
