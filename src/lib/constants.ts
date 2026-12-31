export const ROLES = ["PLAYER", "GUARDIAN", "CLUB_ADMIN", "PLATFORM_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const CONSENT_STATUSES = [
  "NOT_REQUIRED",
  "PENDING",
  "APPROVED",
  "WITHDRAWN",
] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

export const VERIFICATION_STATUSES = ["UNVERIFIED", "PENDING", "VERIFIED"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const POSITIONS = [
  { code: "GK", label: "Goalkeeper" },
  { code: "RB", label: "Right Back" },
  { code: "CB", label: "Centre Back" },
  { code: "LB", label: "Left Back" },
  { code: "CDM", label: "Defensive Midfielder" },
  { code: "CM", label: "Central Midfielder" },
  { code: "CAM", label: "Attacking Midfielder" },
  { code: "RW", label: "Right Winger" },
  { code: "LW", label: "Left Winger" },
  { code: "ST", label: "Striker" },
] as const;

export const POSITION_CODES = POSITIONS.map((p) => p.code);
export type PositionCode = (typeof POSITIONS)[number]["code"];

export const PREFERRED_FEET = ["RIGHT", "LEFT", "BOTH"] as const;
export type PreferredFoot = (typeof PREFERRED_FEET)[number];

export const AVAILABILITY_OPTIONS = ["OPEN_TO_TRIALS", "NOT_LOOKING"] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_OPTIONS)[number];

export const FOOTBALL_CATEGORIES = ["MENS", "WOMENS"] as const;
export type FootballCategory = (typeof FOOTBALL_CATEGORIES)[number];

export const TRIAL_GENDERS = ["MENS", "WOMENS", "MIXED"] as const;
export type TrialGender = (typeof TRIAL_GENDERS)[number];

export const TRIAL_STATUSES = ["DRAFT", "OPEN", "CLOSED"] as const;
export type TrialStatus = (typeof TRIAL_STATUSES)[number];

export const APPLICATION_STATUSES = [
  "SUBMITTED",
  "SHORTLISTED",
  "INVITED",
  "ACCEPTED",
  "DECLINED",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const REGIONS = [
  "Mumbai & Maharashtra",
  "Bengaluru & Karnataka",
  "Kolkata & West Bengal",
  "Delhi NCR",
  "Goa",
  "Kerala",
  "North East India",
  "Odisha",
  "Punjab & Chandigarh",
  "Tamil Nadu",
] as const;

export const COMPETITION_LEVELS = [
  "Academy",
  "Semi-Professional",
  "Step 5-6 Non-League",
  "Regional Amateur",
  "Youth Premier",
] as const;

export const REPORT_TARGET_TYPES = ["PLAYER", "CLUB", "POST", "TRIAL"] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_STATUSES = ["OPEN", "ACTIONED", "DISMISSED"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const AGE_GROUP_FILTERS = ["U14", "U15", "U16", "U17", "U18", "Senior (18+)"] as const;

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  SUBMITTED: "Submitted",
  SHORTLISTED: "Shortlisted",
  INVITED: "Invited to Trial",
  ACCEPTED: "Accepted",
  DECLINED: "Declined by Player",
  REJECTED: "Not Selected",
  WITHDRAWN: "Withdrawn",
};
