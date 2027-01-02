import crypto from "node:crypto";

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_RESENDS = 5;

function getOtpSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be configured in production");
  }
  return "touchline-local-dev-secret";
}

/** Generate a cryptographically random 6-digit numeric OTP code. */
export function generateOtpCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/** Derive an HMAC-SHA256 digest binding the OTP to email and challenge ID. */
export function hashOtpCode(email: string, challengeId: string, otp: string): string {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`otp:${email.toLowerCase().trim()}:${challengeId}:${otp.trim()}`)
    .digest("hex");
}

/** Constant-time verification of a user-submitted 6-digit OTP against stored hash. */
export function verifyOtpCodeHash(
  email: string,
  challengeId: string,
  otp: string,
  expectedHash: string
): boolean {
  if (!/^\d{6}$/.test(otp.trim()) || !expectedHash) {
    return false;
  }
  const actual = hashOtpCode(email, challengeId, otp);
  const actualBuf = Buffer.from(actual, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length === 0 || actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/** Mask an email address for safe UI display without exposing the full inbox. */
export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  if (local.length <= 2) {
    return `${local[0] ?? "*"}*@${domain}`;
  }
  return `${local[0]}${"*".repeat(Math.min(4, local.length - 2))}${local[local.length - 1]}@${domain}`;
}
