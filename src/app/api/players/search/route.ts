import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canSearchPlayers } from "@/lib/permissions";
import { getAgeGroupLabel, isMinor } from "@/lib/age";
import { serializeSafePlayerProfile } from "@/lib/safeguarding";
import { matchesRegionFilter, parseRegion } from "@/lib/india-locations";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  const perm = canSearchPlayers(user);
  if (!perm.allowed || !user) {
    return NextResponse.json({ error: perm.reason }, { status: perm.status });
  }

  const { searchParams } = new URL(request.url);
  const position = searchParams.get("position") || "";
  const ageGroup = searchParams.get("ageGroup") || "";
  const foot = searchParams.get("foot") || "";
  const region = searchParams.get("region") || "";
  const state = searchParams.get("state") || (region ? parseRegion(region).state : "");
  const district = searchParams.get("district") || "";
  const availability = searchParams.get("availability") || "";

  const profiles = await prisma.playerProfile.findMany({
    where: {
      user: { suspended: false },
      ...(foot ? { preferredFoot: foot } : {}),
      ...(availability ? { availability } : {}),
      ...(position
        ? { OR: [{ primaryPosition: position }, { secondaryPosition: position }] }
        : {}),
    },
    include: {
      user: {
        include: { playerLinks: { select: { guardianUserId: true } } },
      },
    },
    orderBy: { displayName: "asc" },
  });

  const now = new Date();
  const safeResults = profiles
    .filter((p) => {
      if (!matchesRegionFilter(p.region, state, district)) {
        return false;
      }
      if (isMinor(p.user.dateOfBirth, now) && p.consentStatus !== "APPROVED") {
        return false;
      }
      if (ageGroup && getAgeGroupLabel(p.user.dateOfBirth, now) !== ageGroup) {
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

  return NextResponse.json({ players: safeResults });
}
