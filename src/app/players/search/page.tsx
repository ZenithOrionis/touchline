import Link from "next/link";
import { redirect } from "next/navigation";
import { MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canSearchPlayers } from "@/lib/permissions";
import { getAgeGroupLabel, getDobBoundsForAgeGroup, isMinor } from "@/lib/age";
import { serializeSafePlayerProfile } from "@/lib/safeguarding";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  AGE_GROUP_FILTERS,
  AVAILABILITY_OPTIONS,
  POSITIONS,
  PREFERRED_FEET,
} from "@/lib/constants";
import { matchesRegionFilter, parseRegion } from "@/lib/india-locations";
import { RegionFilterSelects } from "@/components/shared/RegionSelector";
import { MobileFilterWrapper } from "@/components/shared/MobileFilterWrapper";

export const dynamic = "force-dynamic";

export default async function PlayerSearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    position?: string;
    ageGroup?: string;
    foot?: string;
    state?: string;
    district?: string;
    region?: string;
    availability?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const perm = canSearchPlayers(user);
  if (!perm.allowed) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            <div>
              <h1 className="font-display text-2xl font-bold uppercase">
                Verified Club Access Required
              </h1>
              <p className="mt-1.5 text-sm">{perm.reason}</p>
              <Button asChild size="sm" className="mt-4">
                <Link href="/trials">Browse Open Trials</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const filters = await searchParams;
  const activeState = filters.state || (filters.region ? parseRegion(filters.region).state : "");
  const activeDistrict = filters.district ?? "";
  const now = new Date();
  const dobBounds = filters.ageGroup ? getDobBoundsForAgeGroup(filters.ageGroup, now) : null;
  const regionToken = activeDistrict || (activeState ? activeState.split(" (")[0] : "");

  const profiles = await prisma.playerProfile.findMany({
    where: {
      user: {
        suspended: false,
        ...(dobBounds ? { dateOfBirth: dobBounds } : {}),
      },
      consentStatus: { in: ["NOT_REQUIRED", "APPROVED"] },
      ...(filters.foot ? { preferredFoot: filters.foot } : {}),
      ...(filters.availability ? { availability: filters.availability } : {}),
      ...(regionToken ? { region: { contains: regionToken } } : {}),
      ...(filters.position
        ? {
            OR: [
              { primaryPosition: filters.position },
              { secondaryPosition: filters.position },
            ],
          }
        : {}),
    },
    include: {
      user: {
        include: { playerLinks: { select: { guardianUserId: true } } },
      },
    },
    orderBy: { displayName: "asc" },
    take: 100,
  });

  const safePlayers = profiles
    .filter((p) => {
      if (!matchesRegionFilter(p.region, activeState, activeDistrict)) {
        return false;
      }
      if (isMinor(p.user.dateOfBirth, now) && p.consentStatus !== "APPROVED") {
        return false;
      }
      if (filters.ageGroup && getAgeGroupLabel(p.user.dateOfBirth, now) !== filters.ageGroup) {
        return false;
      }
      return true;
    })
    .map((p) =>
      serializeSafePlayerProfile(user, {
        ...p,
        user: { dateOfBirth: p.user.dateOfBirth, suspended: p.user.suspended },
        linkedGuardianUserIds: p.user.playerLinks.map((g) => g.guardianUserId),
      })
    );

  const activeFilterCount = [
    filters.position,
    filters.ageGroup,
    filters.foot,
    activeState,
    activeDistrict,
    filters.availability,
  ].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Badge variant="success">
            <ShieldCheck className="h-3 w-3" />
            Verified Club Scouting
          </Badge>
        </div>
        <h1 className="mt-1.5 font-display text-2xl font-bold uppercase text-pitch-900 sm:text-3xl">
          Scout Players ({safePlayers.length})
        </h1>
        <p className="text-sm text-muted-foreground">
          Includes adult players and guardian-approved under-18 players (DOB and contact details remain hidden for minors).
        </p>
      </div>

      <MobileFilterWrapper activeFilterCount={activeFilterCount} label="Filter players">
        <form
          method="GET"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7"
        >
        <div>
          <label htmlFor="ps-pos" className="mb-1 block text-xs font-semibold">
            Position
          </label>
          <select
            id="ps-pos"
            name="position"
            defaultValue={filters.position ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">All Positions</option>
            {POSITIONS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.code} — {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ps-age" className="mb-1 block text-xs font-semibold">
            Age Group
          </label>
          <select
            id="ps-age"
            name="ageGroup"
            defaultValue={filters.ageGroup ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">All Ages</option>
            {AGE_GROUP_FILTERS.map((ag) => (
              <option key={ag} value={ag}>
                {ag}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ps-foot" className="mb-1 block text-xs font-semibold">
            Preferred Foot
          </label>
          <select
            id="ps-foot"
            name="foot"
            defaultValue={filters.foot ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">Any Foot</option>
            {PREFERRED_FEET.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <RegionFilterSelects
          idPrefix="ps-region"
          initialState={activeState}
          initialDistrict={activeDistrict}
        />

        <div>
          <label htmlFor="ps-avail" className="mb-1 block text-xs font-semibold">
            Availability
          </label>
          <select
            id="ps-avail"
            name="availability"
            defaultValue={filters.availability ?? ""}
            className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
          >
            <option value="">Any</option>
            {AVAILABILITY_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {a === "OPEN_TO_TRIALS" ? "Open to Trials" : "Not Looking"}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="flex-1">
            Search
          </Button>
          <Button asChild type="button" variant="outline" size="sm">
            <Link href="/players/search">Reset</Link>
          </Button>
        </div>
        </form>
      </MobileFilterWrapper>

      {safePlayers.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No visible players match your filters.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {safePlayers.map((p) => (
            <Card key={p.id} className="hover:border-pitch-700/40 transition-colors">
              <CardContent className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={p.avatarUrl ?? ""}
                    alt={`${p.displayName} avatar`}
                    className="h-12 w-12 rounded-lg border object-cover"
                  />
                  <div className="min-w-0">
                    <Link
                      href={`/players/${p.id}`}
                      className="truncate font-display text-xl font-bold text-pitch-900 hover:underline block"
                    >
                      {p.displayName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {p.ageGroup} · {p.footballCategory === "WOMENS" ? "Women's" : "Men's"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="default">
                    {p.primaryPosition}
                    {p.secondaryPosition ? `/${p.secondaryPosition}` : ""}
                  </Badge>
                  <Badge variant="outline">Foot: {p.preferredFoot}</Badge>
                  <Badge variant={p.availability === "OPEN_TO_TRIALS" ? "success" : "secondary"}>
                    {p.availability === "OPEN_TO_TRIALS" ? "Open to Trials" : "Not Looking"}
                  </Badge>
                </div>

                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-pitch-700" />
                  {p.region}
                </p>

                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link href={`/players/${p.id}`}>View Scouting Card</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
