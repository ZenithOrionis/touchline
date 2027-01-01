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

interface ProfileRef {
  profileId: string;
  profileUserId: string;
  displayName: string;
  avatarUrl: string | null;
  region: string;
  footballCategory: string;
  primaryPosition: string;
  secondaryPosition: string | null;
  preferredFoot: string;
  availability: string;
  bio: string | null;
  consentStatus: string;
  profileDob: string;
  profileSuspended: boolean;
  guardianUserIds: string[];
}

interface DmRef {
  senderId: string;
  recipientId: string;
}

interface PostRef {
  authorSuspended: boolean;
  authorDob: string;
  authorRole: string;
  consentStatus: string | null;
}

interface RawUploadAccessSummary {
  uploadedById: string | null;
  hasClubRef: boolean;
  profiles: ProfileRef[] | string | null;
  dms: DmRef[] | string | null;
  posts: PostRef[] | string | null;
}

function parseJsonArray<T>(value: T[] | string | null | undefined): T[] {
  if (!value) return [];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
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
    const accessRows = await prisma.$queryRaw<RawUploadAccessSummary[]>`
      SELECT
        (
          SELECT uf."uploadedById"
          FROM "UploadedFile" uf
          WHERE uf."filename" = ${filename}
          LIMIT 1
        ) AS "uploadedById",
        EXISTS (
          SELECT 1 FROM "Club" c WHERE c."crestUrl" = ${urlPath}
        ) AS "hasClubRef",
        (
          SELECT COALESCE(json_agg(row_to_json(p)), '[]'::json)
          FROM (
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
              ) AS "guardianUserIds"
            FROM "PlayerProfile" pp
            JOIN "User" pu ON pu."id" = pp."userId"
            WHERE pp."avatarUrl" = ${urlPath}
              OR EXISTS (
                SELECT 1 FROM "Achievement" a
                WHERE a."playerProfileId" = pp."id" AND a."imageUrl" = ${urlPath}
              )
          ) p
        ) AS "profiles",
        (
          SELECT COALESCE(json_agg(json_build_object(
            'senderId', dm."senderId",
            'recipientId', dm."recipientId"
          )), '[]'::json)
          FROM "DirectMessage" dm
          WHERE dm."imageUrl" = ${urlPath} AND dm."deletedAt" IS NULL
        ) AS "dms",
        (
          SELECT COALESCE(json_agg(json_build_object(
            'authorSuspended', au."suspended",
            'authorDob', au."dateOfBirth",
            'authorRole', au."role",
            'consentStatus', app_pp."consentStatus"
          )), '[]'::json)
          FROM "Post" p
          JOIN "User" au ON au."id" = p."authorUserId"
          LEFT JOIN "PlayerProfile" app_pp ON app_pp."id" = p."playerProfileId"
          WHERE p."imageUrl" = ${urlPath}
        ) AS "posts"
    `;

    const summary = accessRows[0];
    const profiles = parseJsonArray(summary?.profiles);
    const dms = parseJsonArray(summary?.dms);
    const posts = parseJsonArray(summary?.posts);
    const hasClubRef = Boolean(summary?.hasClubRef);

    let isRestricted = false;

    for (const profile of profiles) {
      const dob = new Date(profile.profileDob);
      if (isMinor(dob)) isRestricted = true;

      const check = canViewPlayerProfile(viewer, {
        id: profile.profileId,
        userId: profile.profileUserId,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        region: profile.region,
        nationality: null,
        footballCategory: profile.footballCategory,
        primaryPosition: profile.primaryPosition,
        secondaryPosition: profile.secondaryPosition,
        preferredFoot: profile.preferredFoot,
        heightCm: null,
        weightKg: null,
        availability: profile.availability,
        bio: profile.bio,
        consentStatus: profile.consentStatus,
        inviteCode: null,
        user: {
          dateOfBirth: dob,
          suspended: Boolean(profile.profileSuspended),
        },
        linkedGuardianUserIds: Array.isArray(profile.guardianUserIds)
          ? profile.guardianUserIds
          : [],
      });
      if (!check.allowed) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    if (
      posts.some(
        (p) =>
          p.authorSuspended ||
          (p.authorRole === "PLAYER" &&
            isMinor(new Date(p.authorDob)) &&
            p.consentStatus !== "APPROVED")
      )
    ) {
      isRestricted = true;
      if (viewer?.role !== "PLATFORM_ADMIN") {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    if (dms.length > 0) {
      isRestricted = true;
      const viewerAllowedOnDm =
        viewer !== null &&
        dms.some(
          (dm) => viewer.id === dm.senderId || viewer.id === dm.recipientId
        );
      if (!viewerAllowedOnDm) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const isUnattachedUpload =
      !hasClubRef &&
      profiles.length === 0 &&
      posts.length === 0 &&
      dms.length === 0 &&
      summary?.uploadedById !== null;

    if (isUnattachedUpload) {
      isRestricted = true;
      if (
        !viewer ||
        (viewer.id !== summary?.uploadedById && viewer.role !== "PLATFORM_ADMIN")
      ) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const etag = `"${filename}"`;
    const cacheControl = isRestricted
      ? "no-store"
      : "public, max-age=31536000, immutable";

    const securityHeaders: Record<string, string> = {
      "Cache-Control": cacheControl,
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    };

    if (!isRestricted && request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: securityHeaders,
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
          ...securityHeaders,
        },
      });
    }

    const filePath = path.join(UPLOAD_DIR, filename);
    const data = await fs.readFile(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": mimeFromExt(filename),
        ...securityHeaders,
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
