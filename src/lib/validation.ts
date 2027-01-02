import { z } from "zod";
import { ALLOWED_DM_REACTION_EMOJIS } from "./direct-messages-shared";
import {
  APPLICATION_STATUSES,
  AVAILABILITY_OPTIONS,
  FOOTBALL_CATEGORIES,
  POSITION_CODES,
  PREFERRED_FEET,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  TRIAL_GENDERS,
  TRIAL_STATUSES,
  VERIFICATION_STATUSES,
} from "./constants";
import { isValidIndianRegion } from "./india-locations";
import { isValidNationality } from "./nationalities";

const indianRegionSchema = z
  .string()
  .trim()
  .refine(isValidIndianRegion, "Please select a valid Indian state and district");

function isSafeHttpOrUploadUrl(v: string): boolean {
  return (
    v.startsWith("/api/uploads/") ||
    /^https:\/\/.+/i.test(v) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(v)
  );
}

function isSafeSvgDataUri(v: string): boolean {
  if (!v.startsWith("data:image/svg+xml;utf8,")) {
    return false;
  }
  if (v.length > 8192) {
    return false;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(v.slice("data:image/svg+xml;utf8,".length));
  } catch {
    return false;
  }
  const normalized = decoded.trim();
  if (!normalized.startsWith("<svg ") || !normalized.endsWith("</svg>")) {
    return false;
  }
  const forbiddenPattern =
    /<\s*(script|foreignObject|iframe|object|embed|style|animate|set)\b|\bon[a-z]+\s*=|javascript:|(?:xlink:)?href\s*=/i;
  return !forbiddenPattern.test(normalized);
}

function isReasonableDateOfBirth(val: string): boolean {
  const parsed = Date.parse(val);
  if (Number.isNaN(parsed)) return false;
  const dob = new Date(parsed);
  const year = dob.getUTCFullYear();
  return year >= 1920 && dob.getTime() <= Date.now();
}

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v === "" ? null : v ?? null))
  .refine(
    (v) => v === null || isSafeHttpOrUploadUrl(v),
    "Must be a valid https:// URL or uploaded image path"
  );

const optionalAvatarOrCrestUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v === "" ? null : v ?? null))
  .refine(
    (v) => v === null || isSafeHttpOrUploadUrl(v) || isSafeSvgDataUri(v),
    "Must be a valid image URL"
  );

const baseOnboardingFields = {
  role: z.enum(["PLAYER", "GUARDIAN", "CLUB_ADMIN"]),
  dateOfBirth: z.string().refine(isReasonableDateOfBirth, {
    message: "Valid date of birth between 1920 and today required",
  }),
  displayName: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
  region: indianRegionSchema.optional(),
  footballCategory: z.enum(FOOTBALL_CATEGORIES).optional(),
  primaryPosition: z.enum(POSITION_CODES as [string, ...string[]]).optional(),
  clubName: z.string().trim().min(2).max(80).optional(),
  clubLeague: z.string().trim().min(2).max(80).optional(),
  clubLevel: z.string().trim().min(2).max(60).optional(),
  clubLocation: z.string().trim().min(2).max(80).optional(),
  clubDescription: z.string().trim().max(600).optional(),
  guardianInviteCode: z.string().trim().optional(),
};

export const signupSchema = z.object({
  email: z.string().trim().email("Valid email required").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be 128 characters or fewer"),
  ...baseOnboardingFields,
});

export const googleOnboardingSchema = z.object(baseOnboardingFields);

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password must be 128 characters or fewer"),
});

export const updatePlayerProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  region: indianRegionSchema,
  nationality: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v ?? null))
    .refine(
      (v) => v === null || isValidNationality(v),
      "Please select a valid nationality"
    ),
  footballCategory: z.enum(FOOTBALL_CATEGORIES),
  primaryPosition: z.enum(POSITION_CODES as [string, ...string[]]),
  secondaryPosition: z
    .enum(POSITION_CODES as [string, ...string[]])
    .optional()
    .nullable(),
  preferredFoot: z.enum(PREFERRED_FEET),
  heightCm: z.number().int().min(120).max(230).optional().nullable(),
  weightKg: z.number().int().min(35).max(150).optional().nullable(),
  availability: z.enum(AVAILABILITY_OPTIONS),
  bio: z.string().trim().max(500).optional().nullable(),
  avatarUrl: optionalAvatarOrCrestUrl,
});

export const careerEntrySchema = z.object({
  clubName: z.string().trim().min(2).max(80),
  season: z.string().trim().min(4).max(20),
  competitionLevel: z.string().trim().min(2).max(60),
  appearances: z.number().int().min(0).max(200),
  goals: z.number().int().min(0).max(200),
  assists: z.number().int().min(0).max(200),
  cleanSheets: z.number().int().min(0).max(200),
});

export const achievementSchema = z.object({
  title: z.string().trim().min(2).max(100),
  date: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Valid date required"),
  description: z.string().trim().min(4).max(500),
  imageUrl: optionalUrl,
  videoUrl: optionalUrl,
});

export const updateClubSchema = z.object({
  name: z.string().trim().min(2).max(80),
  region: indianRegionSchema,
  location: z.string().trim().min(2).max(80),
  league: z.string().trim().min(2).max(80),
  competitionLevel: z.string().trim().min(2).max(60),
  foundedYear: z.number().int().min(1850).max(2027).optional().nullable(),
  description: z.string().trim().min(10).max(1000),
  crestUrl: optionalAvatarOrCrestUrl,
});

export const squadSchema = z.object({
  name: z.string().trim().min(2).max(60),
  ageGroup: z.string().trim().max(30).optional().nullable(),
  genderCategory: z.enum(TRIAL_GENDERS),
});

export const guardianLinkSchema = z.object({
  inviteCode: z.string().trim().min(4).max(20),
});

export const guardianConsentSchema = z.object({
  playerUserId: z.string().min(1),
  action: z.enum(["APPROVE", "WITHDRAW"]),
});

export const trialWriteSchema = z.object({
  title: z.string().trim().min(4).max(100),
  squadId: z.string().optional().nullable(),
  positionsWanted: z.array(z.string().trim().min(1)).min(1),
  ageMin: z.number().int().min(13).max(45),
  ageMax: z.number().int().min(13).max(45),
  ageGroupLabel: z.string().trim().min(2).max(40),
  genderCategory: z.enum(TRIAL_GENDERS),
  competitionLevel: z.string().trim().min(2).max(60),
  region: indianRegionSchema,
  trialDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Valid trial date required"),
  trialTime: z.string().trim().min(2).max(30),
  venue: z.string().trim().min(3).max(120),
  placesCount: z.number().int().min(1).max(200),
  deadline: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Valid deadline required"),
  whatToBring: z.string().trim().min(3).max(300),
  status: z.enum(TRIAL_STATUSES),
});

export const applyTrialSchema = z.object({
  note: z.string().trim().max(400).optional().nullable(),
});

export const updateApplicationStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  message: z.string().trim().max(500).optional().nullable(),
});

export const applicationMessageSchema = z.object({
  message: z.string().trim().min(2).max(500),
});

const postWriteSchema = z.object({
  body: z.string().trim().min(2).max(800),
  imageUrl: optionalUrl,
  videoUrl: optionalUrl,
});

export const createPostSchema = postWriteSchema;
export const updatePostSchema = postWriteSchema;

export const createPostCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(500, "Comment must be 500 characters or fewer"),
});

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: z.string().min(1),
  reason: z.string().trim().min(3).max(100),
  details: z.string().trim().max(500).optional().nullable(),
});

export const adminVerifyClubSchema = z.object({
  verificationStatus: z.enum(VERIFICATION_STATUSES),
});

export const adminResolveReportSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  resolutionNote: z.string().trim().max(400).optional().nullable(),
});

export const adminSuspendUserSchema = z.object({
  suspended: z.boolean(),
  suspendedReason: z.string().trim().max(300).optional().nullable(),
});

export const sendDirectMessageSchema = z
  .object({
    body: z.string().trim().max(2000).optional().default(""),
    imageUrl: optionalUrl,
    replyToId: z.string().min(1).optional().nullable(),
  })
  .refine(
    (v) => v.body.length > 0 || Boolean(v.imageUrl),
    "Message text or photo is required"
  );

export const editDirectMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message must be 2000 characters or fewer"),
});

export { ALLOWED_DM_REACTION_EMOJIS };

export const conversationPreferenceSchema = z.object({
  action: z.enum([
    "pin",
    "unpin",
    "archive",
    "unarchive",
    "mute",
    "unmute",
    "mark_unread",
    "mark_read",
    "clear",
  ]),
});

export const messageActionSchema = z
  .object({
    action: z.enum(["star", "unstar", "pin", "unpin", "react", "delete_for_me"]),
    emoji: z.enum(ALLOWED_DM_REACTION_EMOJIS).optional(),
  })
  .refine(
    (v) => v.action !== "react" || Boolean(v.emoji),
    "Emoji is required when reacting to a message"
  );

export const forwardMessageSchema = z.object({
  targetUserIds: z
    .array(z.string().min(1))
    .min(1, "Select at least one friend")
    .max(10, "You can forward to at most 10 friends at once"),
});

export const verifyOtpSchema = z.object({
  challengeId: z.string().trim().min(1, "Verification challenge ID is required"),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter the 6-digit verification code"),
});

export const resendOtpSchema = z.object({
  challengeId: z.string().trim().min(1, "Verification challenge ID is required"),
});
