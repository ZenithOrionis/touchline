import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { updatePlayerProfileSchema } from "@/lib/validation";
import { isMinor } from "@/lib/age";
import { parseJsonBody } from "@/lib/http";
import { cleanupOrphanedUpload } from "@/lib/upload-cleanup";

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }
    if (user.role !== "PLAYER" || !user.playerProfileId) {
      return NextResponse.json({ error: "Player profile required" }, { status: 403 });
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = updatePlayerProfileSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid profile data" },
        { status: 400 }
      );
    }

    const existing = await prisma.playerProfile.findUnique({
      where: { id: user.playerProfileId },
      select: { avatarUrl: true },
    });

    const minor = isMinor(user.dateOfBirth);
    const data = parsed.data;

    const updated = await prisma.playerProfile.update({
      where: { id: user.playerProfileId },
      data: {
        displayName: data.displayName,
        region: data.region,
        footballCategory: data.footballCategory,
        primaryPosition: data.primaryPosition,
        secondaryPosition: data.secondaryPosition ?? null,
        preferredFoot: data.preferredFoot,
        availability: data.availability,
        bio: data.bio ?? null,
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        // Safeguarding: never persist adult-only fields for minors
        nationality: minor ? null : data.nationality ?? null,
        heightCm: minor ? null : data.heightCm ?? null,
        weightKg: minor ? null : data.weightKg ?? null,
      },
    });

    if (
      data.avatarUrl !== undefined &&
      existing?.avatarUrl &&
      existing.avatarUrl !== updated.avatarUrl
    ) {
      await cleanupOrphanedUpload(existing.avatarUrl);
    }

    return NextResponse.json({ profile: updated });
  } catch (err) {
    console.error("Profile update error:", err);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
