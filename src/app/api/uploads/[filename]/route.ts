import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canViewPlayerProfile } from "@/lib/safeguarding";

const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");

function mimeFromExt(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
    }

    const urlPath = `/api/uploads/${filename}`;
    const viewer = await getCurrentUser();

    // Safeguarding check: if image belongs to a player profile or achievement, verify viewer access
    const profile = await prisma.playerProfile.findFirst({
      where: {
        OR: [
          { avatarUrl: urlPath },
          { achievements: { some: { imageUrl: urlPath } } },
        ],
      },
      include: {
        user: {
          include: {
            playerLinks: { select: { guardianUserId: true } },
          },
        },
      },
    });

    if (profile) {
      const check = canViewPlayerProfile(viewer, {
        ...profile,
        user: {
          dateOfBirth: profile.user.dateOfBirth,
          suspended: profile.user.suspended,
        },
        linkedGuardianUserIds: profile.user.playerLinks.map((g) => g.guardianUserId),
      });
      if (!check.allowed) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    // Privacy check: if image belongs to a direct message, restrict to conversation participants
    const dm = await prisma.directMessage.findFirst({
      where: { imageUrl: urlPath, deletedAt: null },
      select: { senderId: true, recipientId: true },
    });
    if (dm && (!viewer || (viewer.id !== dm.senderId && viewer.id !== dm.recipientId))) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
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
          "Cache-Control": "private, max-age=300",
        },
      });
    }

    const filePath = path.join(UPLOAD_DIR, filename);
    const data = await fs.readFile(filePath);
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": mimeFromExt(filename),
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
