import { describe, expect, it } from "vitest";
import {
  canTransitionApplicationStatus,
  checkTrialEligibility,
  type EligibilityPlayer,
  type EligibilityTrial,
} from "@/lib/eligibility";

const now = new Date("2027-01-01T00:00:00Z");

function makePlayer(overrides?: Partial<EligibilityPlayer>): EligibilityPlayer {
  return {
    dateOfBirth: new Date("2005-02-01T00:00:00Z"), // 21 now, 22 on 2027-02-15
    suspended: false,
    consentStatus: "NOT_REQUIRED",
    footballCategory: "MENS",
    primaryPosition: "CM",
    secondaryPosition: "CAM",
    ...overrides,
  };
}

function makeTrial(overrides?: Partial<EligibilityTrial>): EligibilityTrial {
  return {
    status: "OPEN",
    trialDate: new Date("2027-02-15T10:00:00Z"),
    deadline: new Date("2027-02-10T10:00:00Z"),
    ageMin: 18,
    ageMax: 28,
    genderCategory: "MENS",
    positionsWanted: "CM,CDM",
    clubVerificationStatus: "VERIFIED",
    ...overrides,
  };
}

describe("Trial eligibility checks", () => {
  it("allows eligible player matching age on trial date, category, and position", () => {
    const res = checkTrialEligibility(makePlayer(), makeTrial(), false, now);
    expect(res.eligible).toBe(true);
    expect(res.reasons).toEqual([]);
    expect(res.ageOnTrialDate).toBe(22);
  });

  it("computes age specifically on trialDate rather than today", () => {
    // Player turns 18 on 2027-02-01 (currently 17 on 2027-01-01, 18 on 2027-02-15)
    const turning18 = makePlayer({
      dateOfBirth: new Date("2009-02-01T00:00:00Z"),
      consentStatus: "APPROVED",
    });
    const res = checkTrialEligibility(turning18, makeTrial(), false, now);
    expect(res.ageOnTrialDate).toBe(18);
    expect(res.eligible).toBe(true);
  });

  it("rejects minor without guardian consent", () => {
    const pendingMinor = makePlayer({
      dateOfBirth: new Date("2011-05-01T00:00:00Z"),
      consentStatus: "PENDING",
    });
    const youthTrial = makeTrial({ ageMin: 15, ageMax: 17 });
    const res = checkTrialEligibility(pendingMinor, youthTrial, false, now);
    expect(res.eligible).toBe(false);
    expect(res.reasons.some((r) => r.includes("Guardian consent"))).toBe(true);
  });

  it("rejects position mismatch, gender mismatch, unverified club, and duplicate applications", () => {
    const mismatchPlayer = makePlayer({
      footballCategory: "WOMENS",
      primaryPosition: "GK",
      secondaryPosition: null,
    });
    const res = checkTrialEligibility(
      mismatchPlayer,
      makeTrial({ clubVerificationStatus: "PENDING" }),
      true,
      now
    );
    expect(res.eligible).toBe(false);
    expect(res.reasons.length).toBeGreaterThanOrEqual(4);
  });

  it("matches secondary position and ANY position trials", () => {
    const secMatch = makePlayer({ primaryPosition: "RW", secondaryPosition: "CM" });
    expect(checkTrialEligibility(secMatch, makeTrial(), false, now).eligible).toBe(true);
    expect(
      checkTrialEligibility(
        makePlayer({ primaryPosition: "GK", secondaryPosition: null }),
        makeTrial({ positionsWanted: "ANY" }),
        false,
        now
      ).eligible
    ).toBe(true);
  });
});

describe("Application status transitions", () => {
  it("enforces valid club and player transitions", () => {
    expect(canTransitionApplicationStatus("CLUB_ADMIN", "SUBMITTED", "SHORTLISTED")).toBe(true);
    expect(canTransitionApplicationStatus("CLUB_ADMIN", "SHORTLISTED", "INVITED")).toBe(true);
    expect(canTransitionApplicationStatus("CLUB_ADMIN", "WITHDRAWN", "SHORTLISTED")).toBe(false);

    expect(canTransitionApplicationStatus("PLAYER", "SUBMITTED", "WITHDRAWN")).toBe(true);
    expect(canTransitionApplicationStatus("PLAYER", "INVITED", "ACCEPTED")).toBe(true);
    expect(canTransitionApplicationStatus("PLAYER", "SUBMITTED", "SHORTLISTED")).toBe(false);
  });
});
