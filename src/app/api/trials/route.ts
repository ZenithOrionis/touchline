import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canCreateOrEditTrial } from "@/lib/permissions";
import { trialWriteSchema } from "@/lib/validation";
import { createNotification } from "@/lib/notifications";

export async function GET() {
  const trials = await prisma.trial.findMany({
    where: { status: "OPEN", club: { verificationStatus: "VERIFIED" } },
    include: {
      club: { select: { id: true, name: true, slug: true, crestUrl: true } },
      squad: { select: { id: true, name: true } },
    },
    orderBy: { trialDate: "asc" },
  });
  return NextResponse.json({ trials });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.clubs.length === 0) {
      return NextResponse.json({ error: "Club admin access required" }, { status: 403 });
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

    const trial = await prisma.trial.create({
      data: {
        clubId,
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

    if (trial.status === "OPEN") {
      const followers = await prisma.follow.findMany({
        where: { clubId },
        select: { followerUserId: true },
      });
      await Promise.all(
        followers.map((f) =>
          createNotification({
            userId: f.followerUserId,
            type: "TRIAL_POSTED",
            title: `New trial from ${user.clubs[0]!.clubName}`,
            body: `${user.clubs[0]!.clubName} published ${trial.title}.`,
            linkUrl: `/trials/${trial.id}`,
          })
        )
      );
    }

    return NextResponse.json({ trial }, { status: 201 });
  } catch (err) {
    console.error("Create trial error:", err);
    return NextResponse.json({ error: "Failed to create trial" }, { status: 500 });
  }
}
