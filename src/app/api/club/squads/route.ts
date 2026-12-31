import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { squadSchema } from "@/lib/validation";

export async function POST(request: Request) {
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
    const body = await request.json();
    const parsed = squadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid squad" },
        { status: 400 }
      );
    }

    const squad = await prisma.squad.create({
      data: {
        clubId,
        name: parsed.data.name,
        ageGroup: parsed.data.ageGroup ?? null,
        genderCategory: parsed.data.genderCategory,
      },
    });

    return NextResponse.json({ squad }, { status: 201 });
  } catch (err) {
    console.error("Squad create error:", err);
    return NextResponse.json({ error: "Failed to create squad" }, { status: 500 });
  }
}
