import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TrialFormClient } from "@/components/trials/TrialFormClient";

export const dynamic = "force-dynamic";

export default async function EditTrialPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "CLUB_ADMIN" || user.clubs.length === 0) {
    redirect("/trials");
  }

  const { id } = await params;
  const trial = await prisma.trial.findUnique({ where: { id } });
  if (!trial) notFound();

  const membership = user.clubs.find((c) => c.clubId === trial.clubId);
  if (!membership) redirect("/club/applicants");

  const squads = await prisma.squad.findMany({
    where: { clubId: trial.clubId },
    orderBy: { name: "asc" },
  });

  return (
    <TrialFormClient
      mode="edit"
      clubVerified={membership.verificationStatus === "VERIFIED"}
      squads={squads.map((s) => ({ id: s.id, name: s.name }))}
      initial={{
        id: trial.id,
        title: trial.title,
        squadId: trial.squadId,
        positionsWanted: trial.positionsWanted.split(",").map((s) => s.trim()),
        ageMin: trial.ageMin,
        ageMax: trial.ageMax,
        ageGroupLabel: trial.ageGroupLabel,
        genderCategory: trial.genderCategory,
        competitionLevel: trial.competitionLevel,
        region: trial.region,
        trialDate: trial.trialDate.toISOString().slice(0, 10),
        trialTime: trial.trialTime,
        venue: trial.venue,
        placesCount: trial.placesCount,
        deadline: trial.deadline.toISOString().slice(0, 10),
        whatToBring: trial.whatToBring,
        status: trial.status,
      }}
    />
  );
}
