import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCreateOrEditTrial } from "@/lib/permissions";
import { trialWriteSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const existing = await prisma.trial.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Trial not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = trialWriteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid trial data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const perm = canCreateOrEditTrial(user, existing.clubId, data.status);
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    if (data.ageMin > data.ageMax) {
      return NextResponse.json(
        { error: "Minimum age cannot exceed maximum age" },
        { status: 400 }
      );
    }

    const updated = await prisma.trial.update({
      where: { id },
      data: {
        squadId: data.squadId || null,
        title: data.title,
        positionsWanted: data.positionsWanted.join(","),
        ageMin: data.ageMin,
        ageMax: data.ageMax,
        ageGroupLabel: data.ageGroupLabel,
        genderCategory: data.genderCategory,
        competitionLevel: data.competitionLevel,
        region: data.region,
        trialDate: new Date(data.trialDate),
        trialTime: data.trialTime,
        venue: data.venue,
        placesCount: data.placesCount,
        deadline: new Date(data.deadline),
        whatToBring: data.whatToBring,
        status: data.status,
      },
    });

    return NextResponse.json({ trial: updated });
  } catch (err) {
    console.error("Update trial error:", err);
    return NextResponse.json({ error: "Failed to update trial" }, { status: 500 });
  }
}
