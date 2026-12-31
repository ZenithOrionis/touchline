import { describe, expect, it } from "vitest";
import { calculateAge, getAgeGroupLabel, isMinor, isUnder13 } from "@/lib/age";
import {
  canViewPlayerProfile,
  serializeSafePlayerProfile,
  type SafeguardingPlayerTarget,
} from "@/lib/safeguarding";
import type { SessionUser } from "@/lib/auth";

function makeTarget(overrides?: Partial<SafeguardingPlayerTarget>): SafeguardingPlayerTarget {
  return {
    id: "prof-1",
    userId: "user-minor",
    displayName: "Jayden Cole",
    avatarUrl: null,
    region: "Mumbai & Maharashtra",
    nationality: "England",
    footballCategory: "MENS",
    primaryPosition: "RW",
    secondaryPosition: "ST",
    preferredFoot: "RIGHT",
    heightCm: 172,
    weightKg: 64,
    availability: "OPEN_TO_TRIALS",
    bio: "Direct winger",
    consentStatus: "APPROVED",
    inviteCode: "JAYD2027",
    user: {
      dateOfBirth: new Date("2011-03-10T00:00:00Z"), // 15 on 2027-01-01
      suspended: false,
    },
    linkedGuardianUserIds: ["user-guardian"],
    ...overrides,
  };
}

function makeViewer(overrides?: Partial<SessionUser>): SessionUser {
  return {
    id: "user-viewer",
    email: "viewer@touchline.demo",
    role: "PLAYER",
    dateOfBirth: new Date("2000-01-01T00:00:00Z"),
    suspended: false,
    playerProfileId: "prof-viewer",
    consentStatus: "NOT_REQUIRED",
    clubs: [],
    linkedMinorUserIds: [],
    ...overrides,
  };
}

describe("Age calculation & classification", () => {
  const refDate = new Date("2027-01-01T00:00:00Z");

  it("calculates exact age at request time before and after birthday", () => {
    expect(calculateAge(new Date("2011-03-10T00:00:00Z"), refDate)).toBe(15);
    expect(calculateAge(new Date("2012-01-01T00:00:00Z"), refDate)).toBe(15);
    expect(calculateAge(new Date("2014-06-01T00:00:00Z"), refDate)).toBe(12);
  });

  it("identifies under-13s, minors (13-17), and age groups", () => {
    expect(isUnder13(new Date("2014-06-01T00:00:00Z"), refDate)).toBe(true);
    expect(isUnder13(new Date("2013-06-01T00:00:00Z"), refDate)).toBe(false);
    expect(isMinor(new Date("2013-06-01T00:00:00Z"), refDate)).toBe(true);
    expect(isMinor(new Date("2009-01-01T00:00:00Z"), refDate)).toBe(false);
    expect(getAgeGroupLabel(new Date("2011-03-10T00:00:00Z"), refDate)).toBe("U16");
    expect(getAgeGroupLabel(new Date("2000-01-01T00:00:00Z"), refDate)).toBe("Senior (18+)");
  });
});

describe("Minor profile safeguarding & redaction", () => {
  const refDate = new Date("2027-01-01T00:00:00Z");

  it("blocks visitors and other players from viewing an approved minor", () => {
    const minorTarget = makeTarget();
    expect(canViewPlayerProfile(null, minorTarget, refDate).allowed).toBe(false);
    expect(canViewPlayerProfile(makeViewer(), minorTarget, refDate).allowed).toBe(false);
  });

  it("blocks unverified clubs from viewing an approved minor", () => {
    const minorTarget = makeTarget();
    const unverifiedClubViewer = makeViewer({
      role: "CLUB_ADMIN",
      clubs: [
        {
          clubId: "c-pending",
          clubSlug: "bramley",
          clubName: "Bramley Town",
          verificationStatus: "PENDING",
          membershipRole: "OWNER",
        },
      ],
    });
    expect(canViewPlayerProfile(unverifiedClubViewer, minorTarget, refDate).allowed).toBe(false);
  });

  it("allows verified clubs to view an approved minor, but blocks pending minors", () => {
    const verifiedClubViewer = makeViewer({
      role: "CLUB_ADMIN",
      clubs: [
        {
          clubId: "c-verified",
          clubSlug: "alderwick",
          clubName: "Alderwick United",
          verificationStatus: "VERIFIED",
          membershipRole: "OWNER",
        },
      ],
    });

    expect(canViewPlayerProfile(verifiedClubViewer, makeTarget(), refDate).allowed).toBe(true);
    expect(
      canViewPlayerProfile(
        verifiedClubViewer,
        makeTarget({ consentStatus: "PENDING" }),
        refDate
      ).allowed
    ).toBe(false);
    expect(
      canViewPlayerProfile(
        verifiedClubViewer,
        makeTarget({ consentStatus: "WITHDRAWN" }),
        refDate
      ).allowed
    ).toBe(false);
  });

  it("allows linked guardian and self to view pending minor", () => {
    const pendingMinor = makeTarget({ consentStatus: "PENDING" });
    const guardianViewer = makeViewer({ id: "user-guardian", role: "GUARDIAN" });
    const selfViewer = makeViewer({ id: "user-minor", role: "PLAYER" });

    expect(canViewPlayerProfile(guardianViewer, pendingMinor, refDate).allowed).toBe(true);
    expect(canViewPlayerProfile(selfViewer, pendingMinor, refDate).allowed).toBe(true);
  });

  it("redacts nationality, height, weight, and inviteCode from minor scouting DTO", () => {
    const verifiedClubViewer = makeViewer({
      role: "CLUB_ADMIN",
      clubs: [
        {
          clubId: "c-verified",
          clubSlug: "alderwick",
          clubName: "Alderwick United",
          verificationStatus: "VERIFIED",
          membershipRole: "OWNER",
        },
      ],
    });

    const dto = serializeSafePlayerProfile(verifiedClubViewer, makeTarget(), refDate);
    expect(dto.isMinor).toBe(true);
    expect(dto.ageGroup).toBe("U16");
    expect(dto.region).toBe("Mumbai & Maharashtra");
    expect(dto.nationality).toBeNull();
    expect(dto.heightCm).toBeNull();
    expect(dto.weightKg).toBeNull();
    expect(dto.inviteCode).toBeNull();
  });
});
