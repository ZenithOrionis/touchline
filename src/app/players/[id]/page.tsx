import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canViewPlayerProfile, serializeSafePlayerProfile } from "@/lib/safeguarding";
import { calculateProfileCompleteness } from "@/lib/completeness";
import { isMinor } from "@/lib/age";
import { canAccessDirectMessages, canCommentOnFeedPost } from "@/lib/permissions";
import { areUsersMutualFriends } from "@/lib/direct-messages";
import { fetchPlayerProfilePosts, getViewerAuthorIdentity } from "@/lib/feed-posts";
import { ScoutingCardView } from "@/components/player/ScoutingCard";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getCurrentUser();

  const profile = await prisma.playerProfile.findUnique({
    where: { id },
    include: {
      user: {
        include: {
          playerLinks: { select: { guardianUserId: true } },
        },
      },
      career: { orderBy: { season: "desc" } },
      achievements: {
        include: {
          confirmedByClub: { select: { name: true } },
        },
        orderBy: { date: "desc" },
      },
    },
  });

  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
          Player Not Found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          No player profile exists at this address.
        </p>
        <Button asChild className="mt-6">
          <Link href="/trials">Browse Open Trials</Link>
        </Button>
      </div>
    );
  }

  const target = {
    ...profile,
    user: {
      dateOfBirth: profile.user.dateOfBirth,
      suspended: profile.user.suspended,
    },
    linkedGuardianUserIds: profile.user.playerLinks.map((g) => g.guardianUserId),
  };

  const access = canViewPlayerProfile(viewer, target);
  if (!access.allowed) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            <div>
              <h1 className="font-display text-2xl font-bold uppercase">
                Profile Unavailable
              </h1>
              <p className="mt-1.5 text-sm">
                {access.reason ?? "This player profile cannot be viewed with your current access."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href="/trials">Browse Open Trials</Link>
                </Button>
                {!viewer && (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/login">Sign in</Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const safeProfile = serializeSafePlayerProfile(viewer, target);
  const profileIsMinor = isMinor(profile.user.dateOfBirth);

  const [posts, viewerIdentity, followers, following, viewerFollow, mutual] =
    await Promise.all([
      profileIsMinor ? Promise.resolve([]) : fetchPlayerProfilePosts(profile.id, viewer),
      getViewerAuthorIdentity(viewer),
      prisma.follow.count({ where: { playerProfileId: profile.id } }),
      prisma.follow.count({ where: { followerUserId: profile.userId } }),
      viewer && viewer.id !== profile.userId
        ? prisma.follow.findUnique({
            where: {
              followerUserId_playerProfileId: {
                followerUserId: viewer.id,
                playerProfileId: profile.id,
              },
            },
            select: { id: true },
          })
        : Promise.resolve(null),
      viewer &&
      viewer.id !== profile.userId &&
      canAccessDirectMessages(viewer).allowed &&
      !(isMinor(viewer.dateOfBirth) && viewer.consentStatus === "WITHDRAWN") &&
      !(profileIsMinor && profile.consentStatus === "WITHDRAWN")
        ? areUsersMutualFriends(viewer.id, profile.userId)
        : Promise.resolve(false),
    ]);

  const followerCount = followers;
  const followingCount = following;
  const isFollowing = Boolean(viewerFollow);
  const canDirectMessage = mutual;

  const completeness = calculateProfileCompleteness({
    isMinor: safeProfile.isMinor,
    avatarUrl: safeProfile.avatarUrl,
    region: safeProfile.region,
    primaryPosition: safeProfile.primaryPosition,
    secondaryPosition: safeProfile.secondaryPosition,
    preferredFoot: safeProfile.preferredFoot,
    nationality: safeProfile.nationality,
    heightCm: safeProfile.heightCm,
    weightKg: safeProfile.weightKg,
    bio: safeProfile.bio,
    careerCount: profile.career.length,
    achievementCount: profile.achievements.length,
  });

  return (
    <ScoutingCardView
      profile={safeProfile}
      career={profile.career}
      achievements={profile.achievements.map((a) => ({
        id: a.id,
        title: a.title,
        date: a.date,
        description: a.description,
        imageUrl: a.imageUrl,
        videoUrl: a.videoUrl,
        confirmedClubName: a.confirmedByClub?.name ?? null,
      }))}
      completeness={completeness}
      isOwner={viewer?.id === profile.userId}
      isAuthenticated={Boolean(viewer)}
      followerCount={followerCount}
      followingCount={followingCount}
      isFollowing={isFollowing}
      canDirectMessage={canDirectMessage}
      targetUserId={profile.userId}
      posts={posts}
      canComment={canCommentOnFeedPost(viewer).allowed}
      viewerIdentity={viewerIdentity}
      viewerPlayerProfileId={viewer?.playerProfileId ?? null}
    />
  );
}
