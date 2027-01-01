import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canManageClubApplicants, requireAuthenticated } from "@/lib/permissions";
import { checkTrialCapacityAvailable } from "@/lib/eligibility";
import { canTransitionApplicationStatus } from "@/lib/eligibility";
import { updateApplicationStatusSchema } from "@/lib/validation";
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@/lib/constants";
import { isMinor } from "@/lib/age";
import { createNotificationsBulk } from "@/lib/notifications";
import { parseJsonBody } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }

    const { id } = await context.params;
    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        trial: {
          include: {
            club: { include: { memberships: { select: { userId: true } } } },
          },
        },
        playerProfile: {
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
        },
      },
    });

    if (!application) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = updateApplicationStatusSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid status update" },
        { status: 400 }
      );
    }

    const nextStatus = parsed.data.status;
    let actorRole: "CLUB_ADMIN" | "PLAYER";

    if (user.role === "CLUB_ADMIN") {
      const perm = canManageClubApplicants(user, application.trial.clubId);
      if (!perm.allowed) {
        return NextResponse.json({ error: perm.reason }, { status: perm.status });
      }
      actorRole = "CLUB_ADMIN";
    } else if (user.role === "PLAYER" && user.playerProfileId === application.playerProfileId) {
      actorRole = "PLAYER";
    } else {
      return NextResponse.json({ error: "Not authorized to update this application" }, { status: 403 });
    }

    if (
      !canTransitionApplicationStatus(
        actorRole,
        application.status as ApplicationStatus,
        nextStatus
      )
    ) {
      return NextResponse.json(
        {
          error: `Cannot move application from ${application.status} to ${nextStatus} as ${actorRole}.`,
        },
        { status: 400 }
      );
    }

    const minorPlayer = isMinor(application.playerProfile.user.dateOfBirth);
    const hasMessage = Boolean(parsed.data.message && parsed.data.message.trim().length > 0);

    const txOutcome = await prisma.$transaction(async (tx) => {
      if (nextStatus === "ACCEPTED" && application.status !== "ACCEPTED") {
        // Serialize concurrent acceptance against trial capacity
        await tx.$executeRaw`SELECT "id" FROM "Trial" WHERE "id" = ${application.trialId} FOR UPDATE`;
        const acceptedCount = await tx.application.count({
          where: { trialId: application.trialId, status: "ACCEPTED" },
        });
        if (!checkTrialCapacityAvailable(acceptedCount, application.trial.placesCount)) {
          return {
            ok: false as const,
            status: 409,
            error: "All places for this trial are already filled.",
          };
        }
      }

      await tx.application.update({
        where: { id: application.id },
        data: { status: nextStatus },
      });

      await tx.applicationEvent.create({
        data: {
          applicationId: application.id,
          actorUserId: user.id,
          eventType: "STATUS_CHANGE",
          fromStatus: application.status,
          toStatus: nextStatus,
          message:
            parsed.data.message?.trim() ||
            `Status updated to ${APPLICATION_STATUS_LABELS[nextStatus]}.`,
          sentToGuardian: actorRole === "CLUB_ADMIN" && minorPlayer && hasMessage,
        },
      });
      return { ok: true as const };
    });

    if (!txOutcome.ok) {
      return NextResponse.json(
        { error: txOutcome.error },
        { status: txOutcome.status }
      );
    }

    if (actorRole === "CLUB_ADMIN") {
      const statusLabel = APPLICATION_STATUS_LABELS[nextStatus];
      const notifications = [
        {
          userId: application.playerProfile.userId,
          type: "APPLICATION_STATUS",
          title: `Application ${statusLabel}`,
          body: `${application.trial.club.name} updated your application for ${application.trial.title} to ${statusLabel}.`,
          linkUrl: "/applications",
        },
      ];

      // Safeguarding: if minor, also notify guardian (especially for any club message)
      if (minorPlayer) {
        for (const g of application.playerProfile.user.playerLinks) {
          notifications.push({
            userId: g.guardianUserId,
            type: hasMessage ? "CLUB_MESSAGE" : "APPLICATION_STATUS",
            title: `${application.trial.club.name} update for ${application.playerProfile.displayName}`,
            body: hasMessage
              ? `${application.trial.club.name} (${statusLabel}): ${parsed.data.message}`
              : `Status changed to ${statusLabel} for ${application.trial.title}.`,
            linkUrl: "/guardian",
          });
        }
      }
      await createNotificationsBulk(notifications);
    } else {
      await createNotificationsBulk(
        application.trial.club.memberships.map((m) => ({
          userId: m.userId,
          type: "APPLICATION_STATUS",
          title: `Applicant ${APPLICATION_STATUS_LABELS[nextStatus]}`,
          body: `${application.playerProfile.displayName} updated their status to ${APPLICATION_STATUS_LABELS[nextStatus]} for ${application.trial.title}.`,
          linkUrl: `/club/applicants?trialId=${application.trialId}`,
        }))
      );
    }

    return NextResponse.json({ status: nextStatus });
  } catch (err) {
    console.error("Update application status error:", err);
    return NextResponse.json({ error: "Failed to update application" }, { status: 500 });
  }
}
