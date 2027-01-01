import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { checkTrialCapacityAvailable, checkTrialEligibility } from "@/lib/eligibility";
import { applyTrialSchema } from "@/lib/validation";
import { isMinor } from "@/lib/age";
import { createNotificationsBulk } from "@/lib/notifications";
import { isPrismaUniqueConstraintError, parseJsonBody } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }
    if (user.role !== "PLAYER" || !user.playerProfileId) {
      return NextResponse.json(
        { error: "Only players can apply to trials" },
        { status: 403 }
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = applyTrialSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid application" },
        { status: 400 }
      );
    }

    const { id: trialId } = await context.params;
    const [trial, profile, existingApp] = await Promise.all([
      prisma.trial.findUnique({
        where: { id: trialId },
        include: {
          club: {
            include: {
              memberships: { select: { userId: true } },
            },
          },
        },
      }),
      prisma.playerProfile.findUnique({
        where: { id: user.playerProfileId },
        include: {
          user: {
            include: {
              playerLinks: {
                where: { status: "APPROVED" },
                select: { guardianUserId: true },
              },
            },
          },
        },
      }),
      prisma.application.findUnique({
        where: {
          trialId_playerProfileId: {
            trialId,
            playerProfileId: user.playerProfileId,
          },
        },
      }),
    ]);

    if (!trial) {
      return NextResponse.json({ error: "Trial not found" }, { status: 404 });
    }
    if (!profile) {
      return NextResponse.json({ error: "Player profile not found" }, { status: 404 });
    }

    const eligibility = checkTrialEligibility(
      {
        dateOfBirth: profile.user.dateOfBirth,
        suspended: profile.user.suspended,
        consentStatus: profile.consentStatus,
        footballCategory: profile.footballCategory,
        primaryPosition: profile.primaryPosition,
        secondaryPosition: profile.secondaryPosition,
      },
      {
        status: trial.status,
        trialDate: trial.trialDate,
        deadline: trial.deadline,
        ageMin: trial.ageMin,
        ageMax: trial.ageMax,
        genderCategory: trial.genderCategory,
        positionsWanted: trial.positionsWanted,
        clubVerificationStatus: trial.club.verificationStatus,
      },
      Boolean(existingApp)
    );

    if (!eligibility.eligible) {
      return NextResponse.json(
        {
          error: eligibility.reasons[0] ?? "You are not eligible for this trial.",
          reasons: eligibility.reasons,
        },
        { status: 403 }
      );
    }

    let outcome:
      | { ok: true; application: Awaited<ReturnType<typeof prisma.application.create>> }
      | { ok: false; status: number; error: string };

    try {
      outcome = await prisma.$transaction(async (tx) => {
        // Lock the parent Trial row so concurrent applications/acceptances serialize capacity checks
        await tx.$executeRaw`SELECT "id" FROM "Trial" WHERE "id" = ${trial.id} FOR UPDATE`;

        const dup = await tx.application.findUnique({
          where: {
            trialId_playerProfileId: {
              trialId: trial.id,
              playerProfileId: profile.id,
            },
          },
          select: { id: true },
        });
        if (dup) {
          return {
            ok: false,
            status: 409,
            error: "You have already applied to this trial.",
          };
        }

        const acceptedCount = await tx.application.count({
          where: { trialId: trial.id, status: "ACCEPTED" },
        });
        if (!checkTrialCapacityAvailable(acceptedCount, trial.placesCount)) {
          return {
            ok: false,
            status: 409,
            error: "All available places for this trial have already been filled.",
          };
        }

        const created = await tx.application.create({
          data: {
            trialId: trial.id,
            playerProfileId: profile.id,
            status: "SUBMITTED",
            note: parsed.data.note ?? null,
          },
        });
        await tx.applicationEvent.create({
          data: {
            applicationId: created.id,
            actorUserId: user.id,
            eventType: "STATUS_CHANGE",
            fromStatus: null,
            toStatus: "SUBMITTED",
            message: "Application submitted.",
          },
        });
        return { ok: true, application: created };
      });
    } catch (err) {
      if (isPrismaUniqueConstraintError(err)) {
        return NextResponse.json(
          { error: "You have already applied to this trial." },
          { status: 409 }
        );
      }
      throw err;
    }

    if (!outcome.ok) {
      return NextResponse.json(
        { error: outcome.error },
        { status: outcome.status }
      );
    }

    const application = outcome.application;

    const notificationsToSend = trial.club.memberships.map((m) => ({
      userId: m.userId,
      type: "NEW_APPLICATION",
      title: "New trial applicant",
      body: `${profile.displayName} (${profile.primaryPosition}) applied for ${trial.title}.`,
      linkUrl: `/club/applicants?trialId=${trial.id}`,
    }));

    if (isMinor(profile.user.dateOfBirth)) {
      for (const g of profile.user.playerLinks) {
        notificationsToSend.push({
          userId: g.guardianUserId,
          type: "MINOR_APPLICATION",
          title: `${profile.displayName} applied to a trial`,
          body: `${profile.displayName} applied to ${trial.title} at ${trial.club.name}.`,
          linkUrl: "/guardian",
        });
      }
    }

    await createNotificationsBulk(notificationsToSend);

    return NextResponse.json({ application }, { status: 201 });
  } catch (err) {
    console.error("Apply trial error:", err);
    return NextResponse.json({ error: "Failed to submit application" }, { status: 500 });
  }
}
