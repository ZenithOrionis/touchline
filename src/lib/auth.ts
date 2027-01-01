import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "./db";
import type { Role } from "./constants";

const COOKIE_NAME = "touchline_session";
const OAUTH_PENDING_COOKIE = "touchline_google_pending";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_PENDING_MAX_AGE_SECONDS = 60 * 15; // 15 minutes

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be configured in production");
  }
  return "touchline-local-dev-secret";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface SessionPayload {
  userId: string;
  sessionVersion: number;
  exp: number;
}

function signObject(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySignedObject<T extends { exp: number }>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parsed = verifySignedObject<SessionPayload>(token);
  if (!parsed || !parsed.userId || typeof parsed.sessionVersion !== "number") {
    return null;
  }
  return parsed;
}

export async function setSessionCookie(userId: string, sessionVersion: number): Promise<void> {
  const token = signObject({
    userId,
    sessionVersion,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  });
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

interface PendingOAuthPayload {
  email: string;
  name: string;
  exp: number;
}

export async function setPendingOAuthCookie(data: {
  email: string;
  name: string;
}): Promise<void> {
  const token = signObject({
    email: data.email.toLowerCase(),
    name: data.name,
    exp: Date.now() + OAUTH_PENDING_MAX_AGE_SECONDS * 1000,
  });
  const cookieStore = await cookies();
  cookieStore.set(OAUTH_PENDING_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_PENDING_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function getPendingOAuthCookie(): Promise<{
  email: string;
  name: string;
} | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(OAUTH_PENDING_COOKIE)?.value;
  if (!raw) return null;
  const parsed = verifySignedObject<PendingOAuthPayload>(raw);
  if (!parsed || !parsed.email) return null;
  return { email: parsed.email, name: parsed.name || "" };
}

export async function clearPendingOAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(OAUTH_PENDING_COOKIE);
}

export interface SessionClubInfo {
  clubId: string;
  clubSlug: string;
  clubName: string;
  clubCrestUrl?: string | null;
  verificationStatus: string;
  membershipRole: string;
}

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  dateOfBirth: Date;
  suspended: boolean;
  playerProfileId: string | null;
  playerDisplayName?: string | null;
  playerPrimaryPosition?: string | null;
  playerAvatarUrl?: string | null;
  consentStatus: string | null;
  clubs: SessionClubInfo[];
  linkedMinorUserIds: string[];
}

interface RawCurrentUserRow {
  id: string;
  email: string;
  role: string;
  dateOfBirth: Date;
  suspended: boolean;
  sessionVersion: number;
  playerProfileId: string | null;
  playerDisplayName: string | null;
  playerPrimaryPosition: string | null;
  playerAvatarUrl: string | null;
  consentStatus: string | null;
  clubs: SessionClubInfo[] | string;
  linkedMinorUserIds: string[] | string;
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const payload = verifySessionToken(raw);
  if (!payload) return null;

  const rows = await prisma.$queryRaw<RawCurrentUserRow[]>`
    SELECT
      u."id",
      u."email",
      u."role",
      u."dateOfBirth",
      u."suspended",
      u."sessionVersion",
      pp."id" AS "playerProfileId",
      pp."displayName" AS "playerDisplayName",
      pp."primaryPosition" AS "playerPrimaryPosition",
      pp."avatarUrl" AS "playerAvatarUrl",
      pp."consentStatus" AS "consentStatus",
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'clubId', c."id",
              'clubSlug', c."slug",
              'clubName', c."name",
              'clubCrestUrl', c."crestUrl",
              'verificationStatus', c."verificationStatus",
              'membershipRole', cm."role"
            )
          )
          FROM "ClubMembership" cm
          JOIN "Club" c ON c."id" = cm."clubId"
          WHERE cm."userId" = u."id"
        ),
        '[]'::json
      ) AS "clubs",
      COALESCE(
        (
          SELECT json_agg(gl."playerUserId")
          FROM "GuardianLink" gl
          WHERE gl."guardianUserId" = u."id"
        ),
        '[]'::json
      ) AS "linkedMinorUserIds"
    FROM "User" u
    LEFT JOIN "PlayerProfile" pp ON pp."userId" = u."id"
    WHERE u."id" = ${payload.userId}
    LIMIT 1
  `;

  const user = rows[0];
  if (!user || user.suspended || user.sessionVersion !== payload.sessionVersion) {
    return null;
  }

  const clubs =
    typeof user.clubs === "string"
      ? (JSON.parse(user.clubs) as SessionClubInfo[])
      : user.clubs;
  const linkedMinorUserIds =
    typeof user.linkedMinorUserIds === "string"
      ? (JSON.parse(user.linkedMinorUserIds) as string[])
      : user.linkedMinorUserIds;

  return {
    id: user.id,
    email: user.email,
    role: user.role as Role,
    dateOfBirth:
      user.dateOfBirth instanceof Date
        ? user.dateOfBirth
        : new Date(user.dateOfBirth),
    suspended: user.suspended,
    playerProfileId: user.playerProfileId ?? null,
    playerDisplayName: user.playerDisplayName ?? null,
    playerPrimaryPosition: user.playerPrimaryPosition ?? null,
    playerAvatarUrl: user.playerAvatarUrl ?? null,
    consentStatus: user.consentStatus ?? null,
    clubs: clubs ?? [],
    linkedMinorUserIds: linkedMinorUserIds ?? [],
  };
});
