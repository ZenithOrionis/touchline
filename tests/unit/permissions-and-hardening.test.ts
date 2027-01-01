import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { resolveSafeOAuthOrigin } from "@/lib/http";
import { canFollowPlayer, canMessageFriend } from "@/lib/permissions";
import { generateGuardianInviteCode } from "@/lib/signup-service";
import { checkTrialCapacityAvailable } from "@/lib/eligibility";
import type { SessionUser } from "@/lib/auth";

function makePlayer(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "player-1",
    email: "player@example.com",
    role: "PLAYER",
    dateOfBirth: new Date("2010-06-01T00:00:00Z"),
    suspended: false,
    playerProfileId: "prof-1",
    consentStatus: "APPROVED",
    clubs: [],
    linkedMinorUserIds: [],
    ...overrides,
  };
}

describe("OAuth origin hardening", () => {
  it("ignores spoofed x-forwarded-host headers and uses allowlisted origin only", () => {
    const spoofed = new NextRequest("https://touchline-wine.vercel.app/api/auth/google/callback", {
      headers: {
        "x-forwarded-host": "evil-phishing.example.com",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveSafeOAuthOrigin(spoofed)).toBe("https://touchline-wine.vercel.app");

    const commaSpoof = new NextRequest("https://touchline-wine.vercel.app/api/auth/google/callback", {
      headers: {
        "x-forwarded-host": "touchline-wine.vercel.app, evil.com",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveSafeOAuthOrigin(commaSpoof)).toBe("https://touchline-wine.vercel.app");

    const allowedEnv = new NextRequest("http://localhost:3000/api/auth/google/callback", {
      headers: {
        "x-forwarded-host": "touchline-wine.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveSafeOAuthOrigin(allowedEnv, ["touchline-wine.vercel.app"])).toBe(
      "https://touchline-wine.vercel.app"
    );
  });
});

describe("Safeguarding withdrawn-consent & invite entropy", () => {
  it("blocks follow-back and DMs when minor consent is WITHDRAWN", () => {
    const viewer = makePlayer({
      id: "adult-viewer",
      dateOfBirth: new Date("2000-01-01T00:00:00Z"),
      consentStatus: "NOT_REQUIRED",
    });

    const withdrawnMinorFollow = canFollowPlayer(viewer, {
      userId: "minor-1",
      suspended: false,
      dateOfBirth: new Date("2011-01-01T00:00:00Z"),
      consentStatus: "WITHDRAWN",
      followsViewer: true,
    });
    expect(withdrawnMinorFollow.allowed).toBe(false);

    const withdrawnMinorDm = canMessageFriend(
      viewer,
      {
        id: "minor-1",
        suspended: false,
        dateOfBirth: new Date("2011-01-01T00:00:00Z"),
        consentStatus: "WITHDRAWN",
      },
      true
    );
    expect(withdrawnMinorDm.allowed).toBe(false);

    const withdrawnSenderDm = canMessageFriend(
      makePlayer({ id: "minor-sender", consentStatus: "WITHDRAWN" }),
      {
        id: "adult-recipient",
        suspended: false,
        dateOfBirth: new Date("2000-01-01T00:00:00Z"),
        consentStatus: "NOT_REQUIRED",
      },
      true
    );
    expect(withdrawnSenderDm.allowed).toBe(false);

    // Active consented minor still allowed mutual-friend DMs
    const consentedMinorDm = canMessageFriend(
      viewer,
      {
        id: "minor-2",
        suspended: false,
        dateOfBirth: new Date("2011-01-01T00:00:00Z"),
        consentStatus: "APPROVED",
      },
      true
    );
    expect(consentedMinorDm.allowed).toBe(true);
  });

  it("generates high-entropy 40-bit guardian invite codes", () => {
    const code = generateGuardianInviteCode();
    expect(code).toMatch(/^TL[0-9A-F]{10}$/);
    const second = generateGuardianInviteCode();
    expect(second).not.toBe(code);
  });

  it("enforces remaining trial places capacity before accepting", () => {
    expect(checkTrialCapacityAvailable(4, 5)).toBe(true);
    expect(checkTrialCapacityAvailable(5, 5)).toBe(false);
    expect(checkTrialCapacityAvailable(6, 5)).toBe(false);
  });
});
