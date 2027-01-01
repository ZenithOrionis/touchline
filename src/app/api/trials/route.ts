import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCreateOrEditTrial } from "@/lib/permissions";
import { trialWriteSchema } from "@/lib/validation";
import { createNotificationsBulk } from "@/lib/notifications";
import { parseJsonBody } from "@/lib/http";

export async function GET() {
  try {
    const trials = await prisma.trial.findMany({
      where: { status: "OPEN", club: { verificationStatus: "VERIFIED" } },
      include: {
        club: { select: { id: true, name: true, slug: true, crestUrl: true } },
        squad: { select: { id: true, name: true } },
      },
      orderBy: { trialDate: "asc" },
      take: 100,
    });
    return NextResponse.json({ trials });
  } catch (err) {
    console.error("List trials error:", err);
    return NextResponse.json({ error: "Failed to load trials" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.clubs.length === 0) {
      return NextResponse.json({ error: "Club admin access required" }, { status: 403 });
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = trialWriteSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid trial data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.ageMin > data.ageMax) {
      return NextResponse.json(
        { error: "Minimum age cannot exceed maximum age" },
        { status: 400 }
      );
    }

    const clubId = user.clubs[0]!.clubId;
    const perm = canCreateOrEditTrial(user, clubId, data.status);
    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    let validSquadId: string | null = null;
    if (data.squadId) {
      const squad = await prisma.squad.findFirst({
        where: { id: data.squadId, clubId },
        select: { id: true },
      });
      if (!squad) {
        return NextResponse.json(
          { error: "Selected squad does not belong to your club" },
          { status: 403 }
        );
      }
      validSquadId = squad.id;
    }

    const trial = await prisma.trial.create({
      data: {
        clubId,
        squadId: validSquadId,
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

    if (trial.status === "OPEN") {
      const followers = await prisma.follow.findMany({
        where: { clubId },
        select: { followerUserId: true },
      });
      await createNotificationsBulk(
        followers.map((f) => ({
          userId: f.followerUserId,
          type: "TRIAL_POSTED",
          title: `New trial from ${user.clubs[0]!.clubName}`,
          body: `${user.clubs[0]!.clubName} published ${trial.title}.`,
          linkUrl: `/trials/${trial.id}`,
        }))
      );
    }

    return NextResponse.json({ trial }, { status: 201 });
  } catch (err) {
    console.error("Create trial error:", err);
    return NextResponse.json({ error: "Failed to create trial" }, { status: 500 });
  }
}
