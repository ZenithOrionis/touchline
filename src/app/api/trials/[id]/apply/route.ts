import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { checkTrialEligibility } from "@/lib/eligibility";
import { applyTrialSchema } from "@/lib/validation";
import { isMinor } from "@/lib/age";
import { createNotification } from "@/lib/notifications";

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

    const body = await request.json().catch(() => ({}));
    const parsed = applyTrialSchema.safeParse(body);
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

    const application = await prisma.$transaction(async (tx) => {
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
      return created;
    });

    // Notify club admins
    await Promise.all(
      trial.club.memberships.map((m) =>
        createNotification({
          userId: m.userId,
          type: "NEW_APPLICATION",
          title: "New trial applicant",
          body: `${profile.displayName} (${profile.primaryPosition}) applied for ${trial.title}.`,
          linkUrl: `/club/applicants?trialId=${trial.id}`,
        })
      )
    );

    // Notify guardian if applicant is a minor
    if (isMinor(profile.user.dateOfBirth)) {
      await Promise.all(
        profile.user.playerLinks.map((g) =>
          createNotification({
            userId: g.guardianUserId,
            type: "MINOR_APPLICATION",
            title: `${profile.displayName} applied to a trial`,
            body: `${profile.displayName} applied to ${trial.title} at ${trial.club.name}.`,
            linkUrl: "/guardian",
          })
        )
      );
    }

    return NextResponse.json({ application }, { status: 201 });
  } catch (err) {
    console.error("Apply trial error:", err);
    return NextResponse.json({ error: "Failed to submit application" }, { status: 500 });
  }
}
