import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { updateClubSchema } from "@/lib/validation";
import { parseJsonBody } from "@/lib/http";
import { cleanupOrphanedUpload } from "@/lib/upload-cleanup";

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }
    if (user.role !== "CLUB_ADMIN" || user.clubs.length === 0) {
      return NextResponse.json({ error: "Club admin access required" }, { status: 403 });
    }

    const clubId = user.clubs[0]!.clubId;
    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = updateClubSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid club details" },
        { status: 400 }
      );
    }

    const existing = await prisma.club.findUnique({
      where: { id: clubId },
      select: { crestUrl: true },
    });

    const updated = await prisma.club.update({
      where: { id: clubId },
      data: {
        name: parsed.data.name,
        region: parsed.data.region,
        location: parsed.data.location,
        league: parsed.data.league,
        competitionLevel: parsed.data.competitionLevel,
        foundedYear: parsed.data.foundedYear ?? null,
        description: parsed.data.description,
        ...(parsed.data.crestUrl !== undefined ? { crestUrl: parsed.data.crestUrl } : {}),
      },
    });

    if (
      parsed.data.crestUrl !== undefined &&
      existing?.crestUrl &&
      existing.crestUrl !== updated.crestUrl
    ) {
      await cleanupOrphanedUpload(existing.crestUrl);
    }

    return NextResponse.json({ club: updated });
  } catch (err) {
    console.error("Club update error:", err);
    return NextResponse.json({ error: "Failed to update club" }, { status: 500 });
  }
}
