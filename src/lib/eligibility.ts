import { calculateAge, isMinor, isUnder13 } from "./age";
import type { ApplicationStatus } from "./constants";

export interface EligibilityPlayer {
  dateOfBirth: Date;
  suspended: boolean;
  consentStatus: string;
  footballCategory: string;
  primaryPosition: string;
  secondaryPosition: string | null;
}

export interface EligibilityTrial {
  status: string;
  trialDate: Date;
  deadline: Date;
  ageMin: number;
  ageMax: number;
  genderCategory: string;
  positionsWanted: string;
  clubVerificationStatus: string;
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
  ageOnTrialDate: number;
}

export function checkTrialEligibility(
  player: EligibilityPlayer,
  trial: EligibilityTrial,
  alreadyApplied: boolean,
  now: Date = new Date()
): EligibilityResult {
  const reasons: string[] = [];
  const ageOnTrialDate = calculateAge(player.dateOfBirth, trial.trialDate);

  if (player.suspended) {
    reasons.push("Your account is currently suspended.");
  }

  if (isUnder13(player.dateOfBirth, now)) {
    reasons.push("Players under 13 cannot use Touchline.");
  }

  if (isMinor(player.dateOfBirth, now) && player.consentStatus !== "APPROVED") {
    reasons.push("Guardian consent must be approved before you can apply to trials.");
  }

  if (trial.clubVerificationStatus !== "VERIFIED") {
    reasons.push("Only verified clubs can accept trial applications.");
  }

  if (trial.status !== "OPEN") {
    reasons.push("This trial is not currently open for applications.");
  }

  if (trial.deadline.getTime() < now.getTime()) {
    reasons.push("The application deadline for this trial has passed.");
  }

  if (alreadyApplied) {
    reasons.push("You have already applied to this trial.");
  }

  if (ageOnTrialDate < trial.ageMin || ageOnTrialDate > trial.ageMax) {
    reasons.push(
      `Age on trial date (${ageOnTrialDate}) is outside the ${trial.ageMin}–${trial.ageMax} range.`
    );
  }

  if (
    trial.genderCategory !== "MIXED" &&
    player.footballCategory !== trial.genderCategory
  ) {
    reasons.push(
      `This trial is for ${trial.genderCategory === "WOMENS" ? "Women's" : "Men's"} football.`
    );
  }

  const wanted = trial.positionsWanted
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (wanted.length > 0 && !wanted.includes("ANY")) {
    const matchesPrimary = wanted.includes(player.primaryPosition.toUpperCase());
    const matchesSecondary =
      player.secondaryPosition !== null &&
      wanted.includes(player.secondaryPosition.toUpperCase());

    if (!matchesPrimary && !matchesSecondary) {
      reasons.push(
        `Positions sought (${wanted.join(", ")}) do not match your listed positions.`
      );
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    ageOnTrialDate,
  };
}

export function checkTrialCapacityAvailable(
  acceptedCount: number,
  placesCount: number
): boolean {
  return acceptedCount < placesCount;
}

const CLUB_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: ["SHORTLISTED", "INVITED", "REJECTED"],
  SHORTLISTED: ["INVITED", "REJECTED"],
  INVITED: ["ACCEPTED", "REJECTED"],
  ACCEPTED: [],
  DECLINED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

const PLAYER_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: ["WITHDRAWN"],
  SHORTLISTED: ["WITHDRAWN"],
  INVITED: ["ACCEPTED", "DECLINED", "WITHDRAWN"],
  ACCEPTED: [],
  DECLINED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function canTransitionApplicationStatus(
  actorRole: "CLUB_ADMIN" | "PLAYER",
  fromStatus: ApplicationStatus,
  toStatus: ApplicationStatus
): boolean {
  if (actorRole === "CLUB_ADMIN") {
    return CLUB_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
  }
  return PLAYER_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}
