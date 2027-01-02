import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Calendar, MapPin, ShieldAlert, ShieldCheck, Trophy } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser, getDefaultHomeForRole } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateShort } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDefaultHomeForRole(user.role));
  }

  const [openTrials, verifiedClubs] = await Promise.all([
    prisma.trial.findMany({
      where: {
        status: "OPEN",
        club: { verificationStatus: "VERIFIED" },
      },
      include: {
        club: { select: { name: true, slug: true, crestUrl: true } },
      },
      orderBy: { trialDate: "asc" },
      take: 4,
    }),
    prisma.club.findMany({
      where: { verificationStatus: "VERIFIED" },
      orderBy: { name: "asc" },
      take: 4,
    }),
  ]);

  return (
    <div>
      {/* Hero */}
      <section className="pitch-grid bg-pitch-900 text-chalk">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-3xl">
            <Badge variant="accent" className="mb-4">
              Association Football Trials & Scouting Cards
            </Badge>
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
              Your football CV.{" "}
              <span className="text-volt">Verified club trials.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base text-chalk/85 sm:text-lg">
              Touchline connects grassroots, academy, and non-league players with verified clubs.
              Build a scouting card, track every application stage, and keep youth football protected
              with guardian-first safeguarding.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:flex-wrap sm:gap-3">
              <Button asChild variant="accent" size="lg" className="w-full sm:w-auto">
                <Link href="/trials">
                  Browse Open Trials
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="w-full sm:w-auto border-chalk/30 bg-pitch-800 text-chalk hover:bg-pitch-700 hover:text-chalk"
              >
                <Link href="/signup">Create Free Account</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="lg"
                className="w-full sm:w-auto text-volt hover:bg-pitch-800 hover:text-volt"
              >
                <Link href="/login">Sign In</Link>
              </Button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-pitch-700 bg-pitch-950/60 p-4">
              <Trophy className="h-5 w-5 text-volt" />
              <h2 className="mt-2 font-display text-lg font-bold uppercase">Scouting Card + CV</h2>
              <p className="mt-1 text-sm text-chalk/75">
                Position profile, preferred foot, season stats, and club-confirmed or self-reported achievements.
              </p>
            </div>
            <div className="rounded-lg border border-pitch-700 bg-pitch-950/60 p-4">
              <ShieldCheck className="h-5 w-5 text-volt" />
              <h2 className="mt-2 font-display text-lg font-bold uppercase">Youth Safeguarding</h2>
              <p className="mt-1 text-sm text-chalk/75">
                Under-13s blocked. Ages 13–17 require guardian consent, hide PII, and stay visible only to verified clubs.
              </p>
            </div>
            <div className="rounded-lg border border-pitch-700 bg-pitch-950/60 p-4">
              <ShieldAlert className="h-5 w-5 text-volt" />
              <h2 className="mt-2 font-display text-lg font-bold uppercase">Zero Trial Fees</h2>
              <p className="mt-1 text-sm text-chalk/75">
                Only verified clubs can publish trials. Never pay anyone to attend a trial on Touchline.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Open Trials Preview */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
              Live Opportunities
            </p>
            <h2 className="font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
              Upcoming Verified Trials
            </h2>
          </div>
          <Link
            href="/trials"
            className="shrink-0 whitespace-nowrap text-sm font-semibold text-pitch-800 underline underline-offset-4 hover:text-pitch-950"
          >
            All trials →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {openTrials.map((trial) => (
            <Card key={trial.id} className="hover:border-pitch-700/40 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-pitch-700">
                      {trial.club.name} · {trial.competitionLevel}
                    </p>
                    <CardTitle className="mt-1 text-xl">
                      <Link href={`/trials/${trial.id}`} className="hover:underline">
                        {trial.title}
                      </Link>
                    </CardTitle>
                  </div>
                  <Badge variant="success">{trial.ageGroupLabel}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-4 w-4 text-pitch-700" />
                    {formatDateShort(trial.trialDate)} · {trial.trialTime}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-pitch-700" />
                    {trial.region}
                  </span>
                </div>
                <p className="text-xs font-medium text-pitch-900">
                  Positions: {trial.positionsWanted} · {trial.placesCount} places
                </p>
                <div className="pt-2">
                  <Button asChild size="sm">
                    <Link href={`/trials/${trial.id}`}>View Trial & Eligibility</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Verified Clubs */}
      <section className="border-t bg-white py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2 sm:gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
                Organisations
              </p>
              <h2 className="font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
                Verified Clubs
              </h2>
            </div>
            <Link
              href="/clubs"
              className="shrink-0 whitespace-nowrap text-sm font-semibold text-pitch-800 underline underline-offset-4"
            >
              Browse all clubs →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {verifiedClubs.map((club) => (
              <Link
                key={club.id}
                href={`/clubs/${club.slug}`}
                className="flex items-center gap-3 rounded-lg border p-3.5 sm:p-4 transition-colors hover:border-pitch-800 hover:bg-pitch-50/50"
              >
                {club.crestUrl && (
                  <img
                    src={club.crestUrl}
                    alt={`${club.name} crest`}
                    className="h-12 w-12 shrink-0 rounded-md"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-lg font-bold text-pitch-900">
                    {club.name}
                  </div>
                  <div className="line-clamp-2 sm:truncate text-xs text-muted-foreground">
                    {club.league} · {club.region}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
