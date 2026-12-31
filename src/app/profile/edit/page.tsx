import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeSafePlayerProfile } from "@/lib/safeguarding";
import { calculateProfileCompleteness } from "@/lib/completeness";
import { PlayerProfileEditClient } from "@/components/player/PlayerProfileEditClient";

export const dynamic = "force-dynamic";

export default async function EditProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "PLAYER" || !user.playerProfileId) {
    redirect("/");
  }

  const profile = await prisma.playerProfile.findUnique({
    where: { id: user.playerProfileId },
    include: {
      user: {
        include: { playerLinks: { select: { guardianUserId: true } } },
      },
      career: { orderBy: { season: "desc" } },
      achievements: {
        include: { confirmedByClub: { select: { name: true } } },
        orderBy: { date: "desc" },
      },
    },
  });

  if (!profile) redirect("/");

  const safeProfile = serializeSafePlayerProfile(user, {
    ...profile,
    user: { dateOfBirth: profile.user.dateOfBirth, suspended: profile.user.suspended },
    linkedGuardianUserIds: profile.user.playerLinks.map((g) => g.guardianUserId),
  });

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
    <PlayerProfileEditClient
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
    />
  );
}
