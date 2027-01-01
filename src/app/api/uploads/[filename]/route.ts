import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canViewPlayerProfile } from "@/lib/safeguarding";
import { isMinor } from "@/lib/age";

const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");

function mimeFromExt(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

interface RawUploadAccessRow {
  profileId: string | null;
  profileUserId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  region: string | null;
  footballCategory: string | null;
  primaryPosition: string | null;
  secondaryPosition: string | null;
  preferredFoot: string | null;
  availability: string | null;
  bio: string | null;
  consentStatus: string | null;
  profileDob: Date | string | null;
  profileSuspended: boolean | null;
  guardianUserIds: string[] | string | null;
  dmSenderId: string | null;
  dmRecipientId: string | null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const [{ filename }, viewer] = await Promise.all([
      context.params,
      getCurrentUser(),
    ]);
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
    }

    const urlPath = `/api/uploads/${filename}`;
    const accessRows = await prisma.$queryRaw<RawUploadAccessRow[]>`
      SELECT
        pp."id" AS "profileId",
        pp."userId" AS "profileUserId",
        pp."displayName",
        pp."avatarUrl",
        pp."region",
        pp."footballCategory",
        pp."primaryPosition",
        pp."secondaryPosition",
        pp."preferredFoot",
        pp."availability",
        pp."bio",
        pp."consentStatus",
        pu."dateOfBirth" AS "profileDob",
        pu."suspended" AS "profileSuspended",
        (
          SELECT COALESCE(json_agg(gl."guardianUserId"), '[]'::json)
          FROM "GuardianLink" gl
          WHERE gl."playerUserId" = pp."userId"
        ) AS "guardianUserIds",
        dm."senderId" AS "dmSenderId",
        dm."recipientId" AS "dmRecipientId"
      FROM (SELECT ${urlPath}::text AS url) target
      LEFT JOIN "PlayerProfile" pp ON (
        pp."avatarUrl" = target.url
        OR EXISTS (
          SELECT 1 FROM "Achievement" a
          WHERE a."playerProfileId" = pp."id" AND a."imageUrl" = target.url
        )
      )
      LEFT JOIN "User" pu ON pu."id" = pp."userId"
      LEFT JOIN "DirectMessage" dm ON dm."imageUrl" = target.url AND dm."deletedAt" IS NULL
      LIMIT 1
    `;

    const access = accessRows[0];
    let isRestricted = false;

    if (access?.profileId && access.profileDob) {
      const dob =
        access.profileDob instanceof Date
          ? access.profileDob
          : new Date(access.profileDob);
      if (isMinor(dob)) isRestricted = true;

      const guardianUserIds =
        typeof access.guardianUserIds === "string"
          ? (JSON.parse(access.guardianUserIds) as string[])
          : access.guardianUserIds ?? [];

      const check = canViewPlayerProfile(viewer, {
        id: access.profileId,
        userId: access.profileUserId ?? "",
        displayName: access.displayName ?? "",
        avatarUrl: access.avatarUrl,
        region: access.region ?? "",
        nationality: null,
        footballCategory: access.footballCategory ?? "MENS",
        primaryPosition: access.primaryPosition ?? "CM",
        secondaryPosition: access.secondaryPosition,
        preferredFoot: access.preferredFoot ?? "RIGHT",
        heightCm: null,
        weightKg: null,
        availability: access.availability ?? "OPEN_TO_TRIALS",
        bio: access.bio,
        consentStatus: access.consentStatus ?? "PENDING",
        inviteCode: null,
        user: {
          dateOfBirth: dob,
          suspended: Boolean(access.profileSuspended),
        },
        linkedGuardianUserIds: guardianUserIds,
      });
      if (!check.allowed) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    if (access?.dmSenderId) {
      isRestricted = true;
      if (
        !viewer ||
        (viewer.id !== access.dmSenderId && viewer.id !== access.dmRecipientId)
      ) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const etag = `"${filename}"`;
    const cacheControl = isRestricted
      ? "private, max-age=3600, must-revalidate"
      : "public, max-age=31536000, immutable";

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": cacheControl,
        },
      });
    }

    const stored = await prisma.uploadedFile.findUnique({
      where: { filename },
      select: { data: true, mimeType: true },
    });

    if (stored) {
      return new NextResponse(new Uint8Array(stored.data), {
        status: 200,
        headers: {
          "Content-Type": stored.mimeType || mimeFromExt(filename),
          "Cache-Control": cacheControl,
          ETag: etag,
        },
      });
    }

    const filePath = path.join(UPLOAD_DIR, filename);
    const data = await fs.readFile(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": mimeFromExt(filename),
        "Cache-Control": cacheControl,
        ETag: etag,
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
