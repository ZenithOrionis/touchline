import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessAdminQueue } from "@/lib/permissions";
import { adminVerifyClubSchema } from "@/lib/validation";
import { createNotificationsBulk } from "@/lib/notifications";
import { parseJsonBody } from "@/lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const perm = canAccessAdminQueue(user);
    if (!perm.allowed || !user) {
      return NextResponse.json({ error: perm.reason }, { status: perm.status });
    }

    const { id } = await context.params;
    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = adminVerifyClubSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid status" },
        { status: 400 }
      );
    }

    const club = await prisma.club.findUnique({
      where: { id },
      include: { memberships: { select: { userId: true } } },
    });
    if (!club) {
      return NextResponse.json({ error: "Club not found" }, { status: 404 });
    }

    const updated = await prisma.club.update({
      where: { id },
      data: { verificationStatus: parsed.data.verificationStatus },
    });

    await createNotificationsBulk(
      club.memberships.map((m) => ({
        userId: m.userId,
        type: "CLUB_VERIFICATION",
        title: `Club verification: ${parsed.data.verificationStatus}`,
        body:
          parsed.data.verificationStatus === "VERIFIED"
            ? `${club.name} is now verified. You can publish open trials and search players.`
            : `${club.name} verification status changed to ${parsed.data.verificationStatus}.`,
        linkUrl: `/clubs/${club.slug}`,
      }))
    );

    return NextResponse.json({ club: updated });
  } catch (err) {
    console.error("Verify club error:", err);
    return NextResponse.json(
      { error: "Failed to update club verification" },
      { status: 500 }
    );
  }
}
