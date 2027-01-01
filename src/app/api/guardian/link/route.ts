import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { requireAuthenticated } from "@/lib/permissions";
import { guardianLinkSchema } from "@/lib/validation";
import { isMinor } from "@/lib/age";
import { createNotification } from "@/lib/notifications";
import { getClientIp, parseJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const auth = requireAuthenticated(user);
    if (!auth.allowed || !user) {
      return NextResponse.json({ error: auth.reason }, { status: auth.status });
    }
    if (user.role !== "GUARDIAN") {
      return NextResponse.json(
        { error: "Only guardians can link under-18 player accounts" },
        { status: 403 }
      );
    }

    const ip = getClientIp(request);
    const rate = await consumeRateLimit({
      key: `guardian:link:${user.id}:${ip}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(
        rate.retryAfterSeconds,
        "Too many invite code attempts. Please wait 15 minutes before trying again."
      );
    }

    const parsedJson = await parseJsonBody(request);
    if (!parsedJson.ok) return parsedJson.response;

    const parsed = guardianLinkSchema.safeParse(parsedJson.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invite code" },
        { status: 400 }
      );
    }

    const playerProfile = await prisma.playerProfile.findUnique({
      where: { inviteCode: parsed.data.inviteCode.trim().toUpperCase() },
      include: { user: true },
    });

    if (!playerProfile || !isMinor(playerProfile.user.dateOfBirth)) {
      return NextResponse.json(
        { error: "No under-18 player found matching that invite code." },
        { status: 404 }
      );
    }

    const link = await prisma.guardianLink.upsert({
      where: {
        guardianUserId_playerUserId: {
          guardianUserId: user.id,
          playerUserId: playerProfile.userId,
        },
      },
      update: {},
      create: {
        guardianUserId: user.id,
        playerUserId: playerProfile.userId,
        status: "PENDING",
      },
    });

    await createNotification({
      userId: playerProfile.userId,
      type: "GUARDIAN_LINKED",
      title: "Guardian linked to your account",
      body: "A parent or guardian linked to your Touchline profile and can now manage consent.",
      linkUrl: "/profile/edit",
    });

    return NextResponse.json({ link });
  } catch (err) {
    console.error("Guardian link error:", err);
    return NextResponse.json({ error: "Failed to link player" }, { status: 500 });
  }
}
