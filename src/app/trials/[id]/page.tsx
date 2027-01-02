import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, CheckCircle2, Clock, MapPin, ShieldAlert, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkTrialEligibility } from "@/lib/eligibility";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NonPaymentNotice } from "@/components/trials/NonPaymentNotice";
import { TrialApplyClient } from "@/components/trials/TrialApplyClient";
import { ReportDialog } from "@/components/shared/ReportDialog";
import { formatDateShort } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TrialDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getCurrentUser();

  const trial = await prisma.trial.findUnique({
    where: { id },
    include: {
      club: true,
      squad: true,
      _count: { select: { applications: true } },
    },
  });

  if (!trial) notFound();

  const isClubOwner = viewer?.clubs.some((c) => c.clubId === trial.clubId) ?? false;
  if (trial.status === "DRAFT" && !isClubOwner && viewer?.role !== "PLATFORM_ADMIN") {
    notFound();
  }

  let alreadyApplied = false;
  let existingStatus: string | null = null;
  let eligibility = null;

  if (viewer?.role === "PLAYER" && viewer.playerProfileId) {
    const [profile, existingApp] = await Promise.all([
      prisma.playerProfile.findUnique({
        where: { id: viewer.playerProfileId },
        include: { user: true },
      }),
      prisma.application.findUnique({
        where: {
          trialId_playerProfileId: {
            trialId: trial.id,
            playerProfileId: viewer.playerProfileId,
          },
        },
      }),
    ]);

    if (existingApp) {
      alreadyApplied = true;
      existingStatus = existingApp.status;
    }

    if (profile) {
      eligibility = checkTrialEligibility(
        {
          dateOfBirth: profile.user.dateOfBirth,
          suspended: profile.user.suspended,
          consentStatus: profile.consentStatus,
          footballCategory: profile.footballCategory,
          primaryPosition: profile.primaryPosition,
          secondaryPosition: profile.secondaryPosition,
        },
        {
          status: trial.status,
          trialDate: trial.trialDate,
          deadline: trial.deadline,
          ageMin: trial.ageMin,
          ageMax: trial.ageMax,
          genderCategory: trial.genderCategory,
          positionsWanted: trial.positionsWanted,
          clubVerificationStatus: trial.club.verificationStatus,
        },
        alreadyApplied
      );
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link href="/trials" className="font-semibold text-pitch-800 hover:underline">
          ← Back to Trials
        </Link>
        <div className="flex items-center gap-2">
          {isClubOwner && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/trials/${trial.id}/edit`}>Edit Trial</Link>
            </Button>
          )}
          <ReportDialog
            targetType="TRIAL"
            targetId={trial.id}
            targetLabel={trial.title}
            isAuthenticated={Boolean(viewer)}
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-pitch-900 text-chalk">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={trial.status === "OPEN" ? "accent" : "secondary"}>
              {trial.status}
            </Badge>
            <Badge variant="outline" className="border-chalk/30 bg-pitch-950/40 text-chalk">
              {trial.ageGroupLabel}
            </Badge>
            <Badge variant="outline" className="border-chalk/30 bg-pitch-950/40 text-chalk">
              {trial.genderCategory}
            </Badge>
            {trial.club.verificationStatus === "VERIFIED" ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" />
                Verified Club
              </Badge>
            ) : (
              <Badge variant="warning">
                <ShieldAlert className="h-3 w-3" />
                Club Unverified
              </Badge>
            )}
          </div>

          <CardTitle className="mt-2 text-2xl sm:text-3xl uppercase">{trial.title}</CardTitle>
          <p className="text-sm text-chalk/80">
            Hosted by{" "}
            <Link href={`/clubs/${trial.club.slug}`} className="font-semibold text-volt underline">
              {trial.club.name}
            </Link>
            {trial.squad ? ` · ${trial.squad.name}` : ""} · {trial.competitionLevel}
          </p>
        </CardHeader>

        <CardContent className="pt-6 space-y-5">
          <NonPaymentNotice />

          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-4 w-4 text-pitch-700" />
              <div>
                <p className="font-semibold text-pitch-900">Trial Date & Time</p>
                <p className="text-muted-foreground">
                  {formatDateShort(trial.trialDate)} at {trial.trialTime}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 text-pitch-700" />
              <div>
                <p className="font-semibold text-pitch-900">Application Deadline</p>
                <p className="text-muted-foreground">{formatDateShort(trial.deadline)}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 text-pitch-700" />
              <div>
                <p className="font-semibold text-pitch-900">Venue & Region</p>
                <p className="text-muted-foreground">
                  {trial.venue} ({trial.region})
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Users className="mt-0.5 h-4 w-4 text-pitch-700" />
              <div>
                <p className="font-semibold text-pitch-900">Places & Applicants</p>
                <p className="text-muted-foreground">
                  {trial.placesCount} places · {trial._count.applications} applications received
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t pt-4 text-sm sm:grid-cols-2">
            <div>
              <p className="font-semibold text-pitch-900">Positions Wanted</p>
              <p className="mt-1 text-muted-foreground">{trial.positionsWanted}</p>
            </div>
            <div>
              <p className="font-semibold text-pitch-900">What to Bring</p>
              <p className="mt-1 text-muted-foreground">{trial.whatToBring}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <TrialApplyClient
        trialId={trial.id}
        viewerRole={viewer?.role ?? null}
        alreadyApplied={alreadyApplied}
        existingApplicationStatus={existingStatus}
        eligibility={eligibility}
      />
    </div>
  );
}
