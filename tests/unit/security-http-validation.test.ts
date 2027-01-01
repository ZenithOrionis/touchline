import { describe, expect, it } from "vitest";
import {
  getClientIp,
  isAllowedSameOriginRequest,
  parseJsonBody,
} from "@/lib/http";
import {
  loginSchema,
  signupSchema,
  updateClubSchema,
  updatePlayerProfileSchema,
} from "@/lib/validation";

describe("HTTP request hardening helpers", () => {
  it("returns 400 NextResponse when JSON body is malformed", async () => {
    const req = new Request("https://touchline-wine.vercel.app/api/posts", {
      method: "POST",
      body: "{bad json",
      headers: { "content-type": "application/json" },
    });

    const parsed = await parseJsonBody(req);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(400);
      const data = (await parsed.response.json()) as { error: string };
      expect(data.error).toMatch(/json/i);
    }
  });

  it("extracts client IP safely from forwarding headers", () => {
    const req = new Request("https://touchline-wine.vercel.app/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(req)).toBe("203.0.113.10");
  });

  it("allows same-origin mutating requests and rejects cross-origin or null origin", () => {
    const sameOriginReq = new Request("https://touchline-wine.vercel.app/api/posts", {
      method: "POST",
      headers: {
        host: "touchline-wine.vercel.app",
        origin: "https://touchline-wine.vercel.app",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(isAllowedSameOriginRequest(sameOriginReq)).toBe(true);

    const evilOriginReq = new Request("https://touchline-wine.vercel.app/api/posts", {
      method: "POST",
      headers: {
        host: "touchline-wine.vercel.app",
        origin: "https://evil.example.com",
      },
    });
    expect(isAllowedSameOriginRequest(evilOriginReq)).toBe(false);

    const nullOriginReq = new Request("https://touchline-wine.vercel.app/api/posts", {
      method: "POST",
      headers: {
        host: "touchline-wine.vercel.app",
        origin: "null",
      },
    });
    expect(isAllowedSameOriginRequest(nullOriginReq)).toBe(false);

    const crossSiteSecFetchReq = new Request("https://touchline-wine.vercel.app/api/posts", {
      method: "POST",
      headers: {
        host: "touchline-wine.vercel.app",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(isAllowedSameOriginRequest(crossSiteSecFetchReq)).toBe(false);
  });
});

describe("Validation security bounds", () => {
  it("caps password length at 128 characters to prevent scrypt DoS", () => {
    const oversized = "a".repeat(129);
    expect(
      loginSchema.safeParse({ email: "test@example.com", password: oversized }).success
    ).toBe(false);
    expect(
      signupSchema.safeParse({
        email: "test@example.com",
        password: oversized,
        role: "PLAYER",
        dateOfBirth: "2000-01-01",
        displayName: "Test Player",
      }).success
    ).toBe(false);
  });

  it("rejects unrealistic dates of birth before 1920 or in the future", () => {
    expect(
      signupSchema.safeParse({
        email: "old@example.com",
        password: "Password123!",
        role: "PLAYER",
        dateOfBirth: "1850-01-01",
        displayName: "Ancient Player",
      }).success
    ).toBe(false);

    expect(
      signupSchema.safeParse({
        email: "future@example.com",
        password: "Password123!",
        role: "PLAYER",
        dateOfBirth: "2099-01-01",
        displayName: "Future Player",
      }).success
    ).toBe(false);
  });

  it("rejects dangerous SVG XSS data URIs while allowing safe default Touchline SVGs and /api/uploads/", () => {
    const baseProfile = {
      displayName: "Test Player",
      region: "Mumbai Suburban, Maharashtra",
      nationality: "India",
      footballCategory: "MENS",
      primaryPosition: "CM",
      secondaryPosition: null,
      preferredFoot: "RIGHT",
      heightCm: 175,
      weightKg: 70,
      availability: "OPEN_TO_TRIALS",
      bio: "Midfielder",
    };

    const xssSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>'
    )}`;
    expect(
      updatePlayerProfileSchema.safeParse({ ...baseProfile, avatarUrl: xssSvg }).success
    ).toBe(false);

    const safeSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0B2B1E"/><text x="60" y="72">TP</text></svg>'
    )}`;
    expect(
      updatePlayerProfileSchema.safeParse({ ...baseProfile, avatarUrl: safeSvg }).success
    ).toBe(true);

    expect(
      updateClubSchema.safeParse({
        name: "Bengaluru FC Demo",
        region: "Bangalore Urban, Karnataka",
        location: "Bengaluru",
        league: "KSFA",
        competitionLevel: "State Premier",
        foundedYear: 2015,
        description: "Community club academy focused on youth.",
        crestUrl: "data:image/svg+xml;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      }).success
    ).toBe(false);
  });
});
