import crypto from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./db";
import type { Role } from "./constants";

const COOKIE_NAME = "touchline_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  return process.env.SESSION_SECRET || "touchline-dev-session-secret-change-in-production";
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

function signPayload(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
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
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || typeof parsed.sessionVersion !== "number" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string, sessionVersion: number): Promise<void> {
  const token = signPayload({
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

export interface SessionClubInfo {
  clubId: string;
  clubSlug: string;
  clubName: string;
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
  consentStatus: string | null;
  clubs: SessionClubInfo[];
  linkedMinorUserIds: string[];
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const payload = verifySessionToken(raw);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: {
      playerProfile: {
        select: { id: true, consentStatus: true },
      },
      clubMemberships: {
        include: {
          club: {
            select: {
              id: true,
              slug: true,
              name: true,
              verificationStatus: true,
            },
          },
        },
      },
      guardianLinks: {
        select: { playerUserId: true, status: true },
      },
    },
  });

  if (!user || user.suspended || user.sessionVersion !== payload.sessionVersion) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role as Role,
    dateOfBirth: user.dateOfBirth,
    suspended: user.suspended,
    playerProfileId: user.playerProfile?.id ?? null,
    consentStatus: user.playerProfile?.consentStatus ?? null,
    clubs: user.clubMemberships.map((m) => ({
      clubId: m.club.id,
      clubSlug: m.club.slug,
      clubName: m.club.name,
      verificationStatus: m.club.verificationStatus,
      membershipRole: m.role,
    })),
    linkedMinorUserIds: user.guardianLinks.map((g) => g.playerUserId),
  };
}
