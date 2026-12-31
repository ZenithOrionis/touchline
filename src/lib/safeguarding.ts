import type { SessionUser } from "./auth";
import { getAgeGroupLabel, isMinor } from "./age";

export interface SafeguardingPlayerTarget {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  region: string;
  nationality: string | null;
  footballCategory: string;
  primaryPosition: string;
  secondaryPosition: string | null;
  preferredFoot: string;
  heightCm: number | null;
  weightKg: number | null;
  availability: string;
  bio: string | null;
  consentStatus: string;
  inviteCode: string | null;
  user: {
    dateOfBirth: Date;
    suspended: boolean;
  };
  linkedGuardianUserIds: string[];
}

export interface SafePlayerProfileDTO {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  region: string;
  ageGroup: string;
  isMinor: boolean;
  nationality: string | null;
  footballCategory: string;
  primaryPosition: string;
  secondaryPosition: string | null;
  preferredFoot: string;
  heightCm: number | null;
  weightKg: number | null;
  availability: string;
  bio: string | null;
  consentStatus: string;
  inviteCode: string | null;
}

export function viewerHasVerifiedClub(viewer: SessionUser | null): boolean {
  if (!viewer || viewer.suspended || viewer.role !== "CLUB_ADMIN") return false;
  return viewer.clubs.some((c) => c.verificationStatus === "VERIFIED");
}

export function canViewPlayerProfile(
  viewer: SessionUser | null,
  target: SafeguardingPlayerTarget,
  asOfDate: Date = new Date()
): { allowed: boolean; reason?: string } {
  if (target.user.suspended && viewer?.role !== "PLATFORM_ADMIN") {
    return { allowed: false, reason: "Account suspended" };
  }

  const minor = isMinor(target.user.dateOfBirth, asOfDate);
  const isSelf = viewer?.id === target.userId;
  const isLinkedGuardian =
    viewer?.role === "GUARDIAN" && target.linkedGuardianUserIds.includes(viewer.id);
  const isPlatformAdmin = viewer?.role === "PLATFORM_ADMIN";

  if (!minor) {
    return { allowed: true };
  }

  // Pending or withdrawn minor profiles are invisible to clubs, visitors, and other players
  if (target.consentStatus !== "APPROVED") {
    if (isSelf || isLinkedGuardian || isPlatformAdmin) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "Minor profile requires approved guardian consent",
    };
  }

  // Approved minor profiles are visible only to self, linked guardian, platform admin, or verified clubs
  if (isSelf || isLinkedGuardian || isPlatformAdmin || viewerHasVerifiedClub(viewer)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: "Minor profiles are visible only to verified clubs",
  };
}

/**
 * Redacts all minor PII (DOB, nationality, height, weight, inviteCode for non-owners)
 * and computes ageGroup dynamically from DOB.
 */
export function serializeSafePlayerProfile(
  viewer: SessionUser | null,
  target: SafeguardingPlayerTarget,
  asOfDate: Date = new Date()
): SafePlayerProfileDTO {
  const minor = isMinor(target.user.dateOfBirth, asOfDate);
  const isSelf = viewer?.id === target.userId;
  const isLinkedGuardian =
    viewer?.role === "GUARDIAN" && target.linkedGuardianUserIds.includes(viewer.id);

  return {
    id: target.id,
    userId: target.userId,
    displayName: target.displayName,
    avatarUrl: target.avatarUrl,
    region: target.region,
    ageGroup: getAgeGroupLabel(target.user.dateOfBirth, asOfDate),
    isMinor: minor,
    // Safeguarding: never expose nationality, height, or weight for minors
    nationality: minor ? null : target.nationality,
    footballCategory: target.footballCategory,
    primaryPosition: target.primaryPosition,
    secondaryPosition: target.secondaryPosition,
    preferredFoot: target.preferredFoot,
    heightCm: minor ? null : target.heightCm,
    weightKg: minor ? null : target.weightKg,
    availability: target.availability,
    bio: target.bio,
    consentStatus: target.consentStatus,
    inviteCode: isSelf || isLinkedGuardian ? target.inviteCode : null,
  };
}
