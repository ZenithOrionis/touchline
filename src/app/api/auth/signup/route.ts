import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { calculateAge, isMinor, isUnder13 } from "@/lib/age";
import { signupSchema } from "@/lib/validation";
import { generateAvatarDataUri, generateCrestDataUri } from "@/lib/svg";
import { REGIONS } from "@/lib/constants";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const dob = new Date(data.dateOfBirth);
    if (Number.isNaN(dob.getTime())) {
      return NextResponse.json({ error: "Invalid date of birth" }, { status: 400 });
    }

    const now = new Date();
    if (isUnder13(dob, now)) {
      return NextResponse.json(
        {
          error:
            "Players under 13 are not permitted to register on Touchline.",
        },
        { status: 403 }
      );
    }

    const age = calculateAge(dob, now);
    if ((data.role === "GUARDIAN" || data.role === "CLUB_ADMIN") && age < 18) {
      return NextResponse.json(
        { error: "Guardians and club administrators must be at least 18 years old." },
        { status: 403 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(data.password);
    const minor = isMinor(dob, now);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email,
          passwordHash,
          role: data.role,
          dateOfBirth: dob,
        },
      });

      if (data.role === "PLAYER") {
        const inviteCode = minor
          ? `TL${crypto.randomBytes(3).toString("hex").toUpperCase()}`
          : null;

        await tx.playerProfile.create({
          data: {
            userId: user.id,
            displayName: data.displayName,
            avatarUrl: generateAvatarDataUri(data.displayName),
            region: data.region ?? REGIONS[0],
            footballCategory: data.footballCategory ?? "MENS",
            primaryPosition: data.primaryPosition ?? "CM",
            preferredFoot: "RIGHT",
            availability: "OPEN_TO_TRIALS",
            consentStatus: minor ? "PENDING" : "NOT_REQUIRED",
            inviteCode,
          },
        });
      }

      if (data.role === "CLUB_ADMIN") {
        const clubName = data.clubName || `${data.displayName} FC`;
        const baseSlug = slugify(clubName) || "club";
        const suffix = crypto.randomBytes(2).toString("hex");
        const slug = `${baseSlug}-${suffix}`;

        const club = await tx.club.create({
          data: {
            slug,
            name: clubName,
            crestUrl: generateCrestDataUri(clubName),
            region: data.region ?? REGIONS[0],
            location: data.clubLocation || (data.region ?? REGIONS[0]),
            league: data.clubLeague || "Regional Amateur League",
            competitionLevel: data.clubLevel || "Regional Amateur",
            description:
              data.clubDescription ||
              `${clubName} official club page on Touchline. Awaiting platform verification.`,
            verificationStatus: "PENDING",
          },
        });

        await tx.clubMembership.create({
          data: {
            userId: user.id,
            clubId: club.id,
            role: "OWNER",
          },
        });

        await tx.squad.create({
          data: {
            clubId: club.id,
            name: "First Team",
            ageGroup: "Senior",
            genderCategory: "MENS",
          },
        });
      }

      return user;
    });

    await setSessionCookie(created.id, created.sessionVersion);

    return NextResponse.json(
      {
        id: created.id,
        role: created.role,
        isMinor: minor,
        consentPending: data.role === "PLAYER" && minor,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Failed to create account" }, { status: 500 });
  }
}
