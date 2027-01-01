import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAgeGroupLabel } from "@/lib/age";
import { GuardianDashboardClient } from "@/components/guardian/GuardianDashboardClient";

export const dynamic = "force-dynamic";

export default async function GuardianPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "GUARDIAN") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-900">
          <h1 className="font-display text-2xl font-bold uppercase">Guardian Access Only</h1>
          <p className="mt-2 text-sm">
            This dashboard is restricted to Guardian accounts managing under-18 players.
          </p>
        </div>
      </div>
    );
  }

  const links = await prisma.guardianLink.findMany({
    where: { guardianUserId: user.id },
    include: {
      player: {
        include: {
          playerProfile: {
            include: {
              applications: {
                include: {
                  trial: {
                    include: {
                      club: { select: { name: true, slug: true } },
                    },
                  },
                  events: {
                    orderBy: { createdAt: "desc" },
                    take: 25,
                  },
                },
                orderBy: { updatedAt: "desc" },
                take: 50,
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const serializedLinks = links
    .filter((l) => l.player.playerProfile !== null)
    .map((l) => {
      const profile = l.player.playerProfile!;
      return {
        linkId: l.id,
        playerUserId: l.playerUserId,
        playerProfileId: profile.id,
        displayName: profile.displayName,
        ageGroup: getAgeGroupLabel(l.player.dateOfBirth),
        region: profile.region,
        primaryPosition: profile.primaryPosition,
        consentStatus: profile.consentStatus,
        applications: profile.applications.map((app) => ({
          id: app.id,
          trialId: app.trialId,
          trialTitle: app.trial.title,
          clubName: app.trial.club.name,
          clubSlug: app.trial.club.slug,
          trialDate: app.trial.trialDate.toISOString(),
          status: app.status,
          clubMessages: app.events
            .filter((ev) => ev.message)
            .map((ev) => ({
              id: ev.id,
              eventType: ev.eventType,
              message: ev.message!,
              sentToGuardian: ev.sentToGuardian,
              createdAt: ev.createdAt.toISOString(),
            })),
        })),
      };
    });

  return <GuardianDashboardClient links={serializedLinks} />;
}
