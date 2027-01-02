import { describe, expect, it } from "vitest";
import {
  generateOtpCode,
  hashOtpCode,
  maskEmailAddress,
  verifyOtpCodeHash,
} from "@/lib/otp";
import { buildVerificationOtpEmail } from "@/lib/mailer";
import { resendOtpSchema, verifyOtpSchema } from "@/lib/validation";

describe("Email OTP generation, hashing, and masking", () => {
  it("generates a 6-digit numeric OTP and verifies constant-time HMAC hash", () => {
    const email = "player@example.com";
    const challengeId = "otp_test_challenge_1";
    const otp = generateOtpCode();

    expect(otp).toMatch(/^\d{6}$/);

    const digest = hashOtpCode(email, challengeId, otp);
    expect(verifyOtpCodeHash(email, challengeId, otp, digest)).toBe(true);
    expect(verifyOtpCodeHash("PLAYER@EXAMPLE.COM", challengeId, otp, digest)).toBe(true);
    expect(verifyOtpCodeHash(email, challengeId, "000000", digest)).toBe(
      otp === "000000"
    );
    expect(verifyOtpCodeHash(email, "other_challenge", otp, digest)).toBe(false);
    expect(verifyOtpCodeHash("other@example.com", challengeId, otp, digest)).toBe(false);
    expect(verifyOtpCodeHash(email, challengeId, "12345", digest)).toBe(false);
  });

  it("masks email addresses safely for UI display", () => {
    expect(maskEmailAddress("ramiz@gmail.com")).toBe("r***z@gmail.com");
    expect(maskEmailAddress("ab@example.org")).toBe("a*@example.org");
  });
});

describe("Thematic Touchline HTML verification email", () => {
  it("renders branded Pitch Green & Volt HTML email and escapes dynamic user input", () => {
    const email = buildVerificationOtpEmail({
      recipientName: '<script>alert("xss")</script> Alex',
      role: "PLAYER",
      otp: "482910",
      expiresMinutes: 10,
    });

    expect(email.subject).toContain("482910");
    expect(email.html).toContain("#0B2B1E");
    expect(email.html).toContain("#A3E635");
    expect(email.html).toContain("482910");
    expect(email.html).toContain("Player Account");
    expect(email.html).toContain("Expires in <strong>10 minutes</strong>");
    expect(email.html).toContain("Never pay anyone to attend a football trial listed on Touchline");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.text).toContain("482910");
  });
});

describe("OTP request validation schemas", () => {
  it("accepts valid 6-digit OTP verify payloads and rejects malformed inputs", () => {
    expect(
      verifyOtpSchema.safeParse({ challengeId: "otp_abc123", otp: "123456" }).success
    ).toBe(true);
    expect(
      verifyOtpSchema.safeParse({ challengeId: "otp_abc123", otp: "12ab56" }).success
    ).toBe(false);
    expect(
      verifyOtpSchema.safeParse({ challengeId: "otp_abc123", otp: "12345" }).success
    ).toBe(false);
    expect(resendOtpSchema.safeParse({ challengeId: "otp_abc123" }).success).toBe(true);
    expect(resendOtpSchema.safeParse({ challengeId: "" }).success).toBe(false);
  });
});
