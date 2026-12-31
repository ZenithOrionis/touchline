import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAgeGroupLabel, isMinor } from "@/lib/age";
import { ClubApplicantsClient } from "@/components/trials/ClubApplicantsClient";

export const dynamic = "force-dynamic";

export default async function ClubApplicantsPage({
  searchParams,
}: {
  searchParams: Promise<{ trialId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "CLUB_ADMIN" || user.clubs.length === 0) {
    redirect("/");
  }

  const { trialId } = await searchParams;
  const club = user.clubs[0]!;
  const clubVerified = club.verificationStatus === "VERIFIED";

  const trials = await prisma.trial.findMany({
    where: { clubId: club.clubId },
    orderBy: { trialDate: "asc" },
  });

  // Safeguarding: only verified clubs can inspect applicant details
  const applications = clubVerified
    ? await prisma.application.findMany({
        where: { trial: { clubId: club.clubId } },
        include: {
          trial: { select: { id: true, title: true } },
          playerProfile: {
            include: {
              user: { select: { dateOfBirth: true, suspended: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  const rows = applications
    .filter((a) => !a.playerProfile.user.suspended)
    .map((a) => ({
      applicationId: a.id,
      trialId: a.trialId,
      trialTitle: a.trial.title,
      playerProfileId: a.playerProfileId,
      displayName: a.playerProfile.displayName,
      primaryPosition: a.playerProfile.primaryPosition,
      secondaryPosition: a.playerProfile.secondaryPosition,
      ageGroup: getAgeGroupLabel(a.playerProfile.user.dateOfBirth),
      isMinor: isMinor(a.playerProfile.user.dateOfBirth),
      region: a.playerProfile.region,
      status: a.status,
      note: a.note,
      appliedAt: a.createdAt.toISOString(),
    }));

  return (
    <ClubApplicantsClient
      clubName={club.clubName}
      clubVerified={clubVerified}
      trials={trials.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        trialDate: t.trialDate.toISOString(),
      }))}
      applicants={rows}
      initialTrialId={trialId}
    />
  );
}
