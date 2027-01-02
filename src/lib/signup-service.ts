import crypto from "node:crypto";
import { prisma } from "./db";
import { hashPassword } from "./auth";
import { calculateAge, isMinor, isUnder13 } from "./age";
import { generateAvatarDataUri, generateCrestDataUri } from "./svg";
import { DEFAULT_REGION } from "./india-locations";
import { isPrismaUniqueConstraintError } from "./http";

/** Generate a 40-bit random guardian invite code (e.g., TL9F3C1A0B24). */
export function generateGuardianInviteCode(): string {
  return `TL${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export interface CreateAccountInput {
  email: string;
  password?: string;
  passwordHash?: string;
  emailVerifiedAt?: Date | null;
  role: "PLAYER" | "GUARDIAN" | "CLUB_ADMIN";
  dateOfBirth: string;
  displayName: string;
  region?: string;
  footballCategory?: "MENS" | "WOMENS";
  primaryPosition?: string;
  clubName?: string;
  clubLeague?: string;
  clubLevel?: string;
  clubLocation?: string;
  clubDescription?: string;
}

export type SignupEligibilityResult =
  | {
      ok: true;
      dob: Date;
      isMinor: boolean;
    }
  | {
      ok: false;
      status: 400 | 403 | 409;
      error: string;
    };

/** Check date-of-birth safeguarding rules and duplicate email before signup or OTP dispatch. */
export async function validateSignupEligibility(input: {
  email: string;
  role: "PLAYER" | "GUARDIAN" | "CLUB_ADMIN";
  dateOfBirth: string;
}): Promise<SignupEligibilityResult> {
  const dob = new Date(input.dateOfBirth);
  if (Number.isNaN(dob.getTime())) {
    return { ok: false, status: 400, error: "Invalid date of birth" };
  }

  const now = new Date();
  if (isUnder13(dob, now)) {
    return {
      ok: false,
      status: 403,
      error: "Players under 13 are not permitted to register on Touchline.",
    };
  }

  const age = calculateAge(dob, now);
  if ((input.role === "GUARDIAN" || input.role === "CLUB_ADMIN") && age < 18) {
    return {
      ok: false,
      status: 403,
      error: "Guardians and club administrators must be at least 18 years old.",
    };
  }

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: "An account with this email already exists.",
    };
  }

  return { ok: true, dob, isMinor: isMinor(dob, now) };
}

export type CreateAccountResult =
  | {
      ok: true;
      id: string;
      sessionVersion: number;
      role: string;
      isMinor: boolean;
      consentPending: boolean;
    }
  | {
      ok: false;
      status: 400 | 403 | 409;
      error: string;
    };

export async function createTouchlineAccount(
  data: CreateAccountInput
): Promise<CreateAccountResult> {
  const eligibility = await validateSignupEligibility({
    email: data.email,
    role: data.role,
    dateOfBirth: data.dateOfBirth,
  });
  if (!eligibility.ok) {
    return eligibility;
  }

  const { dob, isMinor: minor } = eligibility;
  const passwordHash =
    data.passwordHash ??
    (data.password ? hashPassword(data.password) : null);
  if (!passwordHash) {
    return { ok: false, status: 400, error: "Password is required" };
  }

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: data.email,
        passwordHash,
        role: data.role,
        dateOfBirth: dob,
        emailVerifiedAt:
          data.emailVerifiedAt === undefined ? new Date() : data.emailVerifiedAt,
      },
    });

    if (data.role === "PLAYER") {
      const inviteCode = minor ? generateGuardianInviteCode() : null;

      await tx.playerProfile.create({
        data: {
          userId: user.id,
          displayName: data.displayName,
          avatarUrl: generateAvatarDataUri(data.displayName),
          region: data.region ?? DEFAULT_REGION,
          footballCategory: data.footballCategory ?? "MENS",
          primaryPosition: data.primaryPosition ?? "CM",
          preferredFoot: "RIGHT",
          availability: "OPEN_TO_TRIALS",
          consentStatus: minor ? "PENDING" : "NOT_REQUIRED",
          inviteCode,
        },
      });
    }

    if (data.role === "CLUB_ADMIN") {
      const clubName = data.clubName || `${data.displayName} FC`;
      const baseSlug = slugify(clubName) || "club";
      const suffix = crypto.randomBytes(2).toString("hex");
      const slug = `${baseSlug}-${suffix}`;

      const club = await tx.club.create({
        data: {
          slug,
          name: clubName,
          crestUrl: generateCrestDataUri(clubName),
          region: data.region ?? DEFAULT_REGION,
          location: data.clubLocation || (data.region ?? DEFAULT_REGION),
          league: data.clubLeague || "Regional Amateur League",
          competitionLevel: data.clubLevel || "Regional Amateur",
          description:
            data.clubDescription ||
            `${clubName} official club page on Touchline. Awaiting platform verification.`,
          verificationStatus: "PENDING",
        },
      });

      await tx.clubMembership.create({
        data: {
          userId: user.id,
          clubId: club.id,
          role: "OWNER",
        },
      });

      await tx.squad.create({
        data: {
          clubId: club.id,
          name: "First Team",
          ageGroup: "Senior",
          genderCategory: "MENS",
        },
      });
    }

    return user;
  }).catch((err: unknown) => {
    if (isPrismaUniqueConstraintError(err)) {
      return null;
    }
    throw err;
  });

  if (!created) {
    return {
      ok: false,
      status: 409,
      error: "An account with this email already exists.",
    };
  }

  return {
    ok: true,
    id: created.id,
    sessionVersion: created.sessionVersion,
    role: created.role,
    isMinor: minor,
    consentPending: data.role === "PLAYER" && minor,
  };
}
