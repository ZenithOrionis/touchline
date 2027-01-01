import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canManageClubApplicants } from "@/lib/permissions";
import { applicationMessageSchema } from "@/lib/validation";
import { isMinor } from "@/lib/age";
import { createNotification, createNotificationsBulk } from "@/lib/notifications";
import { parseJsonBody } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;

    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        trial: {
          include: { club: { select: { name: true } } },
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

    const perm = canManageClubApplicants(user, application.trial.clubId);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = applicationMessageSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Message is required" },
        { status: 400 }
      );
    }

    const minorPlayer = isMinor(application.playerProfile.user.dateOfBirth);

    const event = await prisma.applicationEvent.create({
      data: {
        applicationId: application.id,
        actorUserId: user.id,
        eventType: "CLUB_MESSAGE",
        message: parsed.data.message,
        sentToGuardian: minorPlayer,
      },
    });

    // Safeguarding: club messages about a minor go to the guardian (player reads them on timeline)
    if (minorPlayer) {
      await createNotificationsBulk(
        application.playerProfile.user.playerLinks.map((g) => ({
          userId: g.guardianUserId,
          type: "CLUB_MESSAGE",
          title: `Message from ${application.trial.club.name}`,
          body: `Regarding ${application.playerProfile.displayName} (${application.trial.title}): ${parsed.data.message}`,
          linkUrl: "/guardian",
        }))
      );
    } else {
      await createNotification({
        userId: application.playerProfile.userId,
        type: "CLUB_MESSAGE",
        title: `Message from ${application.trial.club.name}`,
        body: `${application.trial.title}: ${parsed.data.message}`,
        linkUrl: "/applications",
      });
    }

    return NextResponse.json({ event, routedToGuardian: minorPlayer }, { status: 201 });
  } catch (err) {
    console.error("Application message error:", err);
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}
