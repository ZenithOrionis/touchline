import Link from "next/link";
import { Calendar, MapPin, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NonPaymentNotice } from "@/components/trials/NonPaymentNotice";
import { MobileFilterWrapper } from "@/components/shared/MobileFilterWrapper";
import { RegionFilterSelects } from "@/components/shared/RegionSelector";
import { COMPETITION_LEVELS, POSITIONS } from "@/lib/constants";
import { matchesRegionFilter, parseRegion } from "@/lib/india-locations";
import { formatDateShort } from "@/lib/utils";
import { parseOptionalDateParam } from "@/lib/http";

export const dynamic = "force-dynamic";

export default async function TrialsListPage({
  searchParams,
}: {
  searchParams: Promise<{
    state?: string;
    district?: string;
    region?: string;
    position?: string;
    ageGroup?: string;
    level?: string;
    dateFrom?: string;
  }>;
}) {
  const filters = await searchParams;
  const user = await getCurrentUser();
  const activeState = filters.state || (filters.region ? parseRegion(filters.region).state : "");
  const activeDistrict = filters.district ?? "";
  const validDateFrom = parseOptionalDateParam(filters.dateFrom);
  const regionToken = activeDistrict || (activeState ? activeState.split(" (")[0] : "");

  const ageGroupWhere =
    filters.ageGroup === "U16"
      ? { ageMin: { lte: 15 }, ageMax: { gte: 15 } }
      : filters.ageGroup === "U18"
        ? { ageMin: { lte: 17 }, ageMax: { gte: 16 } }
        : filters.ageGroup === "Senior (18+)"
          ? { ageMax: { gte: 18 } }
          : {};

  const trials = await prisma.trial.findMany({
    where: {
      status: "OPEN",
      club: { verificationStatus: "VERIFIED" },
      ...(filters.level ? { competitionLevel: filters.level } : {}),
      ...(validDateFrom ? { trialDate: { gte: validDateFrom } } : {}),
      ...(regionToken ? { region: { contains: regionToken } } : {}),
      ...(filters.position
        ? {
            OR: [
              { positionsWanted: { contains: filters.position } },
              { positionsWanted: { contains: "ANY" } },
            ],
          }
        : {}),
      ...ageGroupWhere,
    },
    include: {
      club: { select: { name: true, slug: true, crestUrl: true } },
      squad: { select: { name: true } },
      _count: { select: { applications: true } },
    },
    orderBy: { trialDate: "asc" },
    take: 100,
  });

  // Position, region, & ageGroup filter refinement
  const filtered = trials.filter((t) => {
    if (!matchesRegionFilter(t.region, activeState, activeDistrict)) {
      return false;
    }
    if (filters.position) {
      const codes = t.positionsWanted.split(",").map((s) => s.trim());
      if (!codes.includes("ANY") && !codes.includes(filters.position)) {
        return false;
      }
    }
    if (filters.ageGroup) {
      if (filters.ageGroup === "U16" && !(t.ageMin <= 15 && t.ageMax >= 15)) return false;
      if (filters.ageGroup === "U18" && !(t.ageMin <= 17 && t.ageMax >= 16)) return false;
      if (filters.ageGroup === "Senior (18+)" && t.ageMax < 18) return false;
    }
    return true;
  });

  const activeFilterCount = [
    activeState,
    activeDistrict,
    filters.position,
    filters.ageGroup,
    filters.level,
    filters.dateFrom,
  ].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
            Verified Opportunities
          </p>
          <h1 className="font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
            Open Football Trials ({filtered.length})
          </h1>
        </div>
        {user?.role === "CLUB_ADMIN" && (
          <Button asChild variant="accent" size="sm" className="w-full sm:w-auto">
            <Link href="/trials/new">Post New Trial</Link>
          </Button>
        )}
      </div>

      <NonPaymentNotice />

      {/* Filter Form (GET searchParams) - collapsed by default on mobile */}
      <MobileFilterWrapper activeFilterCount={activeFilterCount} label="Filter Trials">
        <form
          method="GET"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7"
        >
        <RegionFilterSelects
          idPrefix="f-region"
          initialState={activeState}
          initialDistrict={activeDistrict}
        />

        <div>
          <label htmlFor="f-pos" className="mb-1 block text-xs font-semibold text-pitch-900">
            Position
          </label>
          <select
            id="f-pos"
            name="position"
            defaultValue={filters.position ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">Any Position</option>
            {POSITIONS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.code} — {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-age" className="mb-1 block text-xs font-semibold text-pitch-900">
            Age Group
          </label>
          <select
            id="f-age"
            name="ageGroup"
            defaultValue={filters.ageGroup ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">All Ages</option>
            <option value="U16">U16</option>
            <option value="U18">U18</option>
            <option value="Senior (18+)">Senior (18+)</option>
          </select>
        </div>

        <div>
          <label htmlFor="f-level" className="mb-1 block text-xs font-semibold text-pitch-900">
            Competition Level
          </label>
          <select
            id="f-level"
            name="level"
            defaultValue={filters.level ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">All Levels</option>
            {COMPETITION_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-date" className="mb-1 block text-xs font-semibold text-pitch-900">
            On or After Date
          </label>
          <input
            id="f-date"
            name="dateFrom"
            type="date"
            defaultValue={filters.dateFrom ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          />
        </div>

        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="flex-1">
            Filter
          </Button>
          <Button asChild type="button" variant="outline" size="sm">
            <Link href="/trials">Reset</Link>
          </Button>
        </div>
        </form>
      </MobileFilterWrapper>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No open trials match your current filters.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((trial) => (
            <Card key={trial.id} className="flex flex-col justify-between">
              <CardHeader className="p-4 sm:p-6 pb-3">
                <div className="flex flex-col-reverse gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/clubs/${trial.club.slug}`}
                      className="text-xs font-bold uppercase tracking-wider text-pitch-700 hover:underline"
                    >
                      {trial.club.name}
                    </Link>
                    <CardTitle className="mt-1 text-lg sm:text-xl leading-snug">
                      <Link href={`/trials/${trial.id}`} className="hover:underline">
                        {trial.title}
                      </Link>
                    </CardTitle>
                  </div>
                  <div className="self-start shrink-0">
                    <Badge variant="success">{trial.ageGroupLabel}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0 space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{trial.competitionLevel}</Badge>
                  <Badge variant="secondary">{trial.genderCategory}</Badge>
                  {trial.squad && <Badge variant="outline">{trial.squad.name}</Badge>}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-pitch-700" />
                    {formatDateShort(trial.trialDate)} · {trial.trialTime}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-pitch-700" />
                    {trial.region}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-pitch-700" />
                    {trial.placesCount} places · {trial._count.applications} applied
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-pitch-900">
                  <span>Positions: {trial.positionsWanted}</span>
                  <span className="whitespace-nowrap">Deadline: {formatDateShort(trial.deadline)}</span>
                </div>

                <div className="pt-1">
                  <Button asChild size="sm">
                    <Link href={`/trials/${trial.id}`}>View Details & Eligibility</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
