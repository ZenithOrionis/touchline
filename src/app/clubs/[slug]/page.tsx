import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, CheckCircle2, Clock, MapPin, ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCommentOnFeedPost } from "@/lib/permissions";
import { fetchClubProfilePosts, getViewerAuthorIdentity } from "@/lib/feed-posts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FollowClubButton } from "@/components/club/FollowClubButton";
import { FollowConnectionsTrigger } from "@/components/shared/FollowConnectionsTrigger";
import { PostsSectionClient } from "@/components/shared/PostsSectionClient";
import { ReportDialog } from "@/components/shared/ReportDialog";
import { formatDateShort } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ClubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const viewer = await getCurrentUser();

  const club = await prisma.club.findUnique({
    where: { slug },
    include: {
      squads: { orderBy: { name: "asc" } },
      trials: {
        where: { status: "OPEN" },
        orderBy: { trialDate: "asc" },
      },
      memberships: { select: { userId: true } },
      _count: { select: { followers: true } },
    },
  });

  if (!club) notFound();

  const memberUserIds = club.memberships.map((m) => m.userId);
  const isClubAdmin = viewer?.clubs.some((c) => c.clubId === club.id) ?? false;
  const [clubPosts, viewerIdentity, followRow, clubFollowingCount] = await Promise.all([
    fetchClubProfilePosts(club.id, viewer),
    getViewerAuthorIdentity(viewer),
    viewer
      ? prisma.follow.findUnique({
          where: {
            followerUserId_clubId: {
              followerUserId: viewer.id,
              clubId: club.id,
            },
          },
        })
      : Promise.resolve(null),
    memberUserIds.length > 0
      ? prisma.follow.count({ where: { followerUserId: { in: memberUserIds } } })
      : Promise.resolve(0),
  ]);
  const isFollowing = Boolean(followRow);

  return (
    <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      {/* Club Header */}
      <div className="overflow-hidden rounded-xl border border-pitch-700 bg-pitch-900 text-chalk shadow-md">
        <div className="pitch-grid p-4 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {club.crestUrl && (
                <img
                  src={club.crestUrl}
                  alt={`${club.name} crest`}
                  className="h-20 w-20 rounded-xl border-2 border-volt/60 bg-pitch-800 object-cover"
                />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {club.verificationStatus === "VERIFIED" ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verified Club
                    </Badge>
                  ) : club.verificationStatus === "PENDING" ? (
                    <Badge variant="warning">
                      <Clock className="h-3.5 w-3.5" />
                      Pending Verification
                    </Badge>
                  ) : (
                    <Badge variant="destructive">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Unverified
                    </Badge>
                  )}
                  <Badge variant="outline" className="border-chalk/30 bg-pitch-950/40 text-chalk">
                    {club.competitionLevel}
                  </Badge>
                  {club.foundedYear && (
                    <span className="text-xs text-chalk/75">Est. {club.foundedYear}</span>
                  )}
                </div>

                <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-4xl">
                  {club.name}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-chalk/80">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-volt" />
                    {club.location} · {club.region}
                  </span>
                  <span>{club.league}</span>
                </p>
                <FollowConnectionsTrigger
                  endpoint={`/api/clubs/${club.slug}/connections`}
                  ownerName={club.name}
                  followerCount={club._count.followers}
                  followingCount={clubFollowingCount}
                  isAuthenticated={Boolean(viewer)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <FollowClubButton
                slug={club.slug}
                initialFollowing={isFollowing}
                initialCount={club._count.followers}
                isAuthenticated={Boolean(viewer)}
              />
              {isClubAdmin && (
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/club/edit">Edit Club</Link>
                  </Button>
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/trials/new">Post Trial</Link>
                  </Button>
                </>
              )}
              <div className="rounded-md bg-white/95">
                <ReportDialog
                  targetType="CLUB"
                  targetId={club.id}
                  targetLabel={club.name}
                  isAuthenticated={Boolean(viewer)}
                />
              </div>
            </div>
          </div>

          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-chalk/85">
            {club.description}
          </p>

          {club.verificationStatus !== "VERIFIED" && (
            <div className="mt-5 rounded-lg border border-amber-300/30 bg-amber-950/60 px-4 py-2.5 text-xs text-amber-100">
              This club is currently <strong>{club.verificationStatus.toLowerCase()}</strong> and cannot publish open trials, search players, or inspect applicant details until verified by a platform administrator.
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Squads */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-xl uppercase text-pitch-900">Squads</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {club.squads.length === 0 ? (
              <p className="text-sm text-muted-foreground">No squads listed.</p>
            ) : (
              club.squads.map((sq) => (
                <div key={sq.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <span className="font-semibold text-pitch-900">{sq.name}</span>
                  <div className="flex gap-1.5">
                    {sq.ageGroup && <Badge variant="secondary">{sq.ageGroup}</Badge>}
                    <Badge variant="outline">{sq.genderCategory}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Open Trials + Posts */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl uppercase text-pitch-900">
                Open Trials ({club.trials.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {club.trials.length === 0 ? (
                <p className="text-sm text-muted-foreground">No open trials at the moment.</p>
              ) : (
                club.trials.map((trial) => (
                  <div key={trial.id} className="flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <Link href={`/trials/${trial.id}`} className="font-display text-lg font-bold text-pitch-900 hover:underline">
                        {trial.title}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDateShort(trial.trialDate)} · {trial.trialTime}
                        </span>
                        <span>{trial.ageGroupLabel}</span>
                        <span>Positions: {trial.positionsWanted}</span>
                      </p>
                    </div>
                    <Button asChild size="sm">
                      <Link href={`/trials/${trial.id}`}>View Trial</Link>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <PostsSectionClient
            title="Club Updates"
            initialPosts={clubPosts}
            emptyMessage="No club posts yet."
            isAuthenticated={Boolean(viewer)}
            canComment={canCommentOnFeedPost(viewer).allowed}
            viewerIdentity={viewerIdentity}
            viewerPlayerProfileId={viewer?.playerProfileId ?? null}
            headerAction={
              isClubAdmin ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/feed">Publish Club Update</Link>
                </Button>
              ) : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}
