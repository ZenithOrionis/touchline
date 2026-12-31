import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMinor } from "@/lib/age";
import { PlayerApplicationsClient } from "@/components/trials/PlayerApplicationsClient";

export const dynamic = "force-dynamic";

export default async function PlayerApplicationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "PLAYER" || !user.playerProfileId) {
    redirect("/trials");
  }

  const applications = await prisma.application.findMany({
    where: { playerProfileId: user.playerProfileId },
    include: {
      trial: {
        include: {
          club: { select: { name: true, slug: true } },
        },
      },
      events: {
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <PlayerApplicationsClient
      isMinor={isMinor(user.dateOfBirth)}
      applications={applications.map((a) => ({
        id: a.id,
        trialId: a.trialId,
        trialTitle: a.trial.title,
        trialDate: a.trial.trialDate.toISOString(),
        clubName: a.trial.club.name,
        clubSlug: a.trial.club.slug,
        status: a.status,
        note: a.note,
        createdAt: a.createdAt.toISOString(),
        events: a.events.map((ev) => ({
          id: ev.id,
          eventType: ev.eventType,
          fromStatus: ev.fromStatus,
          toStatus: ev.toStatus,
          message: ev.message,
          sentToGuardian: ev.sentToGuardian,
          createdAt: ev.createdAt.toISOString(),
        })),
      }))}
    />
  );
}
