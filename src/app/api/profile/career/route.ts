import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { careerEntrySchema } from "@/lib/validation";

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

    const body = await request.json();
    const parsed = careerEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid career entry" },
        { status: 400 }
      );
    }

    const entry = await prisma.careerEntry.create({
      data: {
        playerProfileId: user.playerProfileId,
        ...parsed.data,
      },
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    console.error("Career entry create error:", err);
    return NextResponse.json({ error: "Failed to add career entry" }, { status: 500 });
  }
}
