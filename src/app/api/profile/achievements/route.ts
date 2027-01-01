import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { achievementSchema } from "@/lib/validation";
import { parseJsonBody } from "@/lib/http";

export async function POST(request: Request) {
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

    const parsed = achievementSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid achievement" },
        { status: 400 }
      );
    }

    const achievement = await prisma.achievement.create({
      data: {
        playerProfileId: user.playerProfileId,
        title: parsed.data.title,
        date: new Date(parsed.data.date),
        description: parsed.data.description,
        imageUrl: parsed.data.imageUrl ?? null,
        videoUrl: parsed.data.videoUrl ?? null,
        confirmedByClubId: null, // Always self-reported when created by player
      },
    });

    return NextResponse.json({ achievement }, { status: 201 });
  } catch (err) {
    console.error("Achievement create error:", err);
    return NextResponse.json({ error: "Failed to add achievement" }, { status: 500 });
  }
}
