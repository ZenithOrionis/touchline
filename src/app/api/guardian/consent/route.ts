import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { guardianConsentSchema } from "@/lib/validation";
import { createNotification } from "@/lib/notifications";
import { parseJsonBody } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }
    if (user.role !== "GUARDIAN") {
      return NextResponse.json(
        { error: "Only guardians can approve or withdraw consent" },
        { status: 403 }
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = guardianConsentSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const link = await prisma.guardianLink.findUnique({
      where: {
        guardianUserId_playerUserId: {
          guardianUserId: user.id,
          playerUserId: parsed.data.playerUserId,
        },
      },
      include: {
        player: {
          include: { playerProfile: true },
        },
      },
    });

    if (!link || !link.player.playerProfile) {
      return NextResponse.json(
        { error: "You are not linked to this player" },
        { status: 403 }
      );
    }

    const nextStatus = parsed.data.action === "APPROVE" ? "APPROVED" : "WITHDRAWN";

    await prisma.$transaction(async (tx) => {
      await tx.guardianLink.update({
        where: { id: link.id },
        data: {
          status: nextStatus,
          consentedAt: nextStatus === "APPROVED" ? new Date() : link.consentedAt,
          withdrawnAt: nextStatus === "WITHDRAWN" ? new Date() : null,
        },
      });

      await tx.playerProfile.update({
        where: { id: link.player.playerProfile!.id },
        data: { consentStatus: nextStatus },
      });

      // If consent is withdrawn, withdraw active open applications so clubs cannot proceed
      if (nextStatus === "WITHDRAWN") {
        const activeApps = await tx.application.findMany({
          where: {
            playerProfileId: link.player.playerProfile!.id,
            status: { in: ["SUBMITTED", "SHORTLISTED", "INVITED"] },
          },
        });

        for (const app of activeApps) {
          await tx.application.update({
            where: { id: app.id },
            data: { status: "WITHDRAWN" },
          });
          await tx.applicationEvent.create({
            data: {
              applicationId: app.id,
              actorUserId: user.id,
              eventType: "STATUS_CHANGE",
              fromStatus: app.status,
              toStatus: "WITHDRAWN",
              message: "Guardian consent withdrawn; application automatically withdrawn.",
              sentToGuardian: true,
            },
          });
        }
      }
    });

    await createNotification({
      userId: link.playerUserId,
      type: "GUARDIAN_CONSENT",
      title:
        nextStatus === "APPROVED"
          ? "Guardian consent approved"
          : "Guardian consent withdrawn",
      body:
        nextStatus === "APPROVED"
          ? "Your profile is now visible to verified clubs and you can apply to eligible trials."
          : "Your guardian withdrew consent. Your profile is hidden and trial applications are paused.",
      linkUrl: "/applications",
    });

    return NextResponse.json({ status: nextStatus });
  } catch (err) {
    console.error("Guardian consent error:", err);
    return NextResponse.json({ error: "Failed to update consent" }, { status: 500 });
  }
}
