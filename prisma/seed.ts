import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth";
import { generateAvatarDataUri, generateCrestDataUri } from "../src/lib/svg";

try {
  process.loadEnvFile();
} catch {
  // Ignore if .env is absent and env vars are already provided
}

const prisma = new PrismaClient();

function dobFromAge(yearsOld: number, monthOffset = 2, day = 14): Date {
  const now = new Date();
  const year = now.getUTCFullYear() - yearsOld;
  const month = (now.getUTCMonth() + monthOffset) % 12;
  // Ensure birthday already passed or is well-determined so exact age equals yearsOld
  const adjustedYear = month > now.getUTCMonth() ? year - 1 : year;
  return new Date(Date.UTC(adjustedYear, month, day));
}

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(10, 0, 0, 0);
  return d;
}

async function main() {
  console.log("Resetting and seeding Touchline database...");

  // Wipe tables in dependency order
  await prisma.report.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.follow.deleteMany();
  await prisma.post.deleteMany();
  await prisma.applicationEvent.deleteMany();
  await prisma.application.deleteMany();
  await prisma.trial.deleteMany();
  await prisma.achievement.deleteMany();
  await prisma.careerEntry.deleteMany();
  await prisma.squad.deleteMany();
  await prisma.clubMembership.deleteMany();
  await prisma.club.deleteMany();
  await prisma.guardianLink.deleteMany();
  await prisma.playerProfile.deleteMany();
  await prisma.user.deleteMany();

  const demoPasswordHash = hashPassword("Touchline2027!");

  // 1. Platform Admin
  const platformAdmin = await prisma.user.create({
    data: {
      email: "admin@touchline.demo",
      passwordHash: demoPasswordHash,
      role: "PLATFORM_ADMIN",
      dateOfBirth: dobFromAge(34),
    },
  });

  // 2. Clubs (4 VERIFIED, 1 PENDING) + Club Admins + Squads
  const clubSpecs = [
    {
      slug: "alderwick-united",
      name: "Alderwick United",
      region: "Mumbai & Maharashtra",
      location: "Alderwick Park, East London",
      league: "Isthmian South Division",
      competitionLevel: "Semi-Professional",
      foundedYear: 1924,
      description:
        "Community-rooted semi-professional club running senior, women's, and youth development pathways across East London.",
      verificationStatus: "VERIFIED",
      primaryHex: "#0B2B1E",
      accentHex: "#B6F500",
      adminEmail: "alderwick.admin@touchline.demo",
      squads: [
        { name: "First Team", ageGroup: "Senior", genderCategory: "MENS" },
        { name: "U18 Scholars", ageGroup: "U18", genderCategory: "MENS" },
        { name: "Women's First Team", ageGroup: "Senior", genderCategory: "WOMENS" },
      ],
    },
    {
      slug: "northgate-rovers",
      name: "Northgate Rovers",
      region: "Bengaluru & Karnataka",
      location: "Millfield Ground, Greater Manchester",
      league: "Northern Counties Premier",
      competitionLevel: "Step 5-6 Non-League",
      foundedYear: 1951,
      description:
        "Step 5 non-league side known for promoting local academy graduates into senior football.",
      verificationStatus: "VERIFIED",
      primaryHex: "#103828",
      accentHex: "#FDE047",
      adminEmail: "northgate.admin@touchline.demo",
      squads: [
        { name: "First Team", ageGroup: "Senior", genderCategory: "MENS" },
        { name: "U16 Academy", ageGroup: "U16", genderCategory: "MENS" },
        { name: "U18 Development", ageGroup: "U18", genderCategory: "MENS" },
      ],
    },
    {
      slug: "cotswold-athletic",
      name: "Cotswold Athletic",
      region: "Goa",
      location: "Meadow Lane Complex, Gloucestershire",
      league: "Western Youth & Women's Premier",
      competitionLevel: "Youth Premier",
      foundedYear: 2004,
      description:
        "Regional player development hub focused on technical youth coaching and girls' football pathways.",
      verificationStatus: "VERIFIED",
      primaryHex: "#0F2942",
      accentHex: "#B6F500",
      adminEmail: "cotswold.admin@touchline.demo",
      squads: [
        { name: "Boys U15 Premier", ageGroup: "U15", genderCategory: "MENS" },
        { name: "Girls U16-U18 Pathway", ageGroup: "U18", genderCategory: "WOMENS" },
      ],
    },
    {
      slug: "tynebank-fc",
      name: "Tynebank FC",
      region: "North East India",
      location: "Riverside Training Centre, Gateshead",
      league: "North East Regional Premier",
      competitionLevel: "Academy",
      foundedYear: 1988,
      description:
        "Full-time academy environment operating elite men's and women's senior and youth squads.",
      verificationStatus: "VERIFIED",
      primaryHex: "#1E293B",
      accentHex: "#38BDF8",
      adminEmail: "tynebank.admin@touchline.demo",
      squads: [
        { name: "Women's First Team", ageGroup: "Senior", genderCategory: "WOMENS" },
        { name: "Men's U18 Academy", ageGroup: "U18", genderCategory: "MENS" },
        { name: "First Team", ageGroup: "Senior", genderCategory: "MENS" },
      ],
    },
    {
      slug: "bramley-town",
      name: "Bramley Town",
      region: "Delhi NCR",
      location: "Station Road Pitch, Warwickshire",
      league: "Midland Amateur League",
      competitionLevel: "Regional Amateur",
      foundedYear: 1976,
      description:
        "Newly registered grassroots club awaiting Touchline verification before hosting open trials.",
      verificationStatus: "PENDING",
      primaryHex: "#3F1D2B",
      accentHex: "#F7F7F4",
      adminEmail: "bramley.admin@touchline.demo",
      squads: [
        { name: "First Team", ageGroup: "Senior", genderCategory: "MENS" },
        { name: "Reserve XI", ageGroup: "Senior", genderCategory: "MENS" },
      ],
    },
  ];

  const clubs: Array<{
    id: string;
    slug: string;
    name: string;
    region: string;
    verificationStatus: string;
    adminUserId: string;
    squadIds: string[];
  }> = [];

  for (const spec of clubSpecs) {
    const adminUser = await prisma.user.create({
      data: {
        email: spec.adminEmail,
        passwordHash: demoPasswordHash,
        role: "CLUB_ADMIN",
        dateOfBirth: dobFromAge(36),
      },
    });

    const club = await prisma.club.create({
      data: {
        slug: spec.slug,
        name: spec.name,
        crestUrl: generateCrestDataUri(spec.name, spec.primaryHex, spec.accentHex),
        region: spec.region,
        location: spec.location,
        league: spec.league,
        competitionLevel: spec.competitionLevel,
        foundedYear: spec.foundedYear,
        description: spec.description,
        verificationStatus: spec.verificationStatus,
      },
    });

    await prisma.clubMembership.create({
      data: {
        userId: adminUser.id,
        clubId: club.id,
        role: "OWNER",
      },
    });

    const squadIds: string[] = [];
    for (const sq of spec.squads) {
      const createdSquad = await prisma.squad.create({
        data: {
          clubId: club.id,
          name: sq.name,
          ageGroup: sq.ageGroup,
          genderCategory: sq.genderCategory,
        },
      });
      squadIds.push(createdSquad.id);
    }

    clubs.push({
      id: club.id,
      slug: club.slug,
      name: club.name,
      region: club.region,
      verificationStatus: club.verificationStatus,
      adminUserId: adminUser.id,
      squadIds,
    });
  }

  // 3. Guardians (2: 1 approved link, 1 pending consent)
  const guardianClaire = await prisma.user.create({
    data: {
      email: "claire.cole@touchline.demo",
      passwordHash: demoPasswordHash,
      role: "GUARDIAN",
      dateOfBirth: dobFromAge(43),
    },
  });

  const guardianAnil = await prisma.user.create({
    data: {
      email: "anil.patel@touchline.demo",
      passwordHash: demoPasswordHash,
      role: "GUARDIAN",
      dateOfBirth: dobFromAge(45),
    },
  });

  // 4. 25 Players (adults + minors, men's + women's, all 10 positions)
  const playerSpecs = [
    // Featured Demo Accounts
    {
      email: "mason.reid@touchline.demo",
      displayName: "Mason Reid",
      age: 22,
      region: "Mumbai & Maharashtra",
      nationality: "England",
      footballCategory: "MENS",
      primaryPosition: "CM",
      secondaryPosition: "CAM",
      preferredFoot: "RIGHT",
      heightCm: 179,
      weightKg: 73,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Box-to-box central midfielder with Step 4 experience, high press intensity, and progressive passing range.",
      clubHistory: { clubName: "Barking Vale FC", season: "2025/26", level: "Step 5-6 Non-League", apps: 31, goals: 6, assists: 11, cs: 0 },
      achievement: { title: "Isthmian South Team of the Month", description: "Named in March Team of the Month after 3 goals and 4 assists.", confirmedByClubIdx: 0 },
    },
    {
      email: "chloe.hart@touchline.demo",
      displayName: "Chloe Hart",
      age: 20,
      region: "North East India",
      nationality: "England",
      footballCategory: "WOMENS",
      primaryPosition: "ST",
      secondaryPosition: "RW",
      preferredFoot: "LEFT",
      heightCm: 171,
      weightKg: 62,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Left-footed striker comfortable leading the line or drifting right to cut inside.",
      clubHistory: { clubName: "Durham Harbour Women", season: "2025/26", level: "Semi-Professional", apps: 24, goals: 17, assists: 5, cs: 0 },
      achievement: { title: "Regional League Golden Boot Runner-up", description: "Scored 17 goals in 24 league appearances.", confirmedByClubIdx: 3 },
    },
    {
      email: "jayden.cole@touchline.demo",
      displayName: "Jayden Cole",
      age: 15,
      region: "Mumbai & Maharashtra",
      nationality: null,
      footballCategory: "MENS",
      primaryPosition: "RW",
      secondaryPosition: "ST",
      preferredFoot: "RIGHT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "JAYD2027",
      guardianUserId: guardianClaire.id,
      bio: "Direct wide forward focused on 1v1 take-ons and back-post runs.",
      clubHistory: { clubName: "Hackney Marsh Youth", season: "2025/26", level: "Youth Premier", apps: 22, goals: 14, assists: 9, cs: 0 },
      achievement: { title: "County Cup Final Man of the Match", description: "Scored twice in U15 County Cup Final.", confirmedByClubIdx: null },
    },
    {
      email: "ruby.patel@touchline.demo",
      displayName: "Ruby Patel",
      age: 14,
      region: "Goa",
      nationality: null,
      footballCategory: "WOMENS",
      primaryPosition: "CM",
      secondaryPosition: "CAM",
      preferredFoot: "RIGHT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "PENDING",
      inviteCode: "RUBY2027",
      guardianUserId: guardianAnil.id,
      bio: "Ball-playing midfielder awaiting guardian sign-off to join regional trials.",
      clubHistory: { clubName: "Bath Abbey Girls", season: "2025/26", level: "Youth Premier", apps: 18, goals: 4, assists: 10, cs: 0 },
      achievement: null,
    },
    // Remaining 21 players covering all positions, regions, genders, adults & consented minors
    {
      email: "ethan.brooks@touchline.demo",
      displayName: "Ethan Brooks",
      age: 24,
      region: "Bengaluru & Karnataka",
      nationality: "England",
      footballCategory: "MENS",
      primaryPosition: "GK",
      secondaryPosition: null,
      preferredFoot: "RIGHT",
      heightCm: 190,
      weightKg: 84,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Commanding goalkeeper with strong distribution and 14 clean sheets last season.",
      clubHistory: { clubName: "Salford Moor FC", season: "2025/26", level: "Step 5-6 Non-League", apps: 34, goals: 0, assists: 1, cs: 14 },
      achievement: { title: "League Golden Glove", description: "14 clean sheets across 34 league starts.", confirmedByClubIdx: 1 },
    },
    {
      email: "sophie.grant@touchline.demo",
      displayName: "Sophie Grant",
      age: 21,
      region: "Mumbai & Maharashtra",
      nationality: "Scotland",
      footballCategory: "WOMENS",
      primaryPosition: "CB",
      secondaryPosition: "RB",
      preferredFoot: "RIGHT",
      heightCm: 174,
      weightKg: 65,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Composed ball-playing centre-back with experience defending high lines.",
      clubHistory: { clubName: "Camden Town Women", season: "2025/26", level: "Semi-Professional", apps: 26, goals: 2, assists: 2, cs: 11 },
      achievement: null,
    },
    {
      email: "kieran.omalley@touchline.demo",
      displayName: "Kieran O'Malley",
      age: 17,
      region: "Bengaluru & Karnataka",
      nationality: null,
      footballCategory: "MENS",
      primaryPosition: "LB",
      secondaryPosition: "LW",
      preferredFoot: "LEFT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "KIER2027",
      guardianUserId: guardianClaire.id,
      bio: "Attacking left-back with overlapping pace and set-piece delivery.",
      clubHistory: { clubName: "Cheshire Academy U17", season: "2025/26", level: "Academy", apps: 25, goals: 3, assists: 8, cs: 9 },
      achievement: null,
    },
    {
      email: "amara.mensah@touchline.demo",
      displayName: "Amara Mensah",
      age: 19,
      region: "Mumbai & Maharashtra",
      nationality: "England",
      footballCategory: "WOMENS",
      primaryPosition: "CDM",
      secondaryPosition: "CM",
      preferredFoot: "RIGHT",
      heightCm: 168,
      weightKg: 60,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Anchor midfielder strong in duels and breaking opposition transitions.",
      clubHistory: { clubName: "Southwark Athletic Women", season: "2025/26", level: "Semi-Professional", apps: 21, goals: 1, assists: 4, cs: 0 },
      achievement: null,
    },
    {
      email: "liam.callaghan@touchline.demo",
      displayName: "Liam Callaghan",
      age: 23,
      region: "Kolkata & West Bengal",
      nationality: "Ireland",
      footballCategory: "MENS",
      primaryPosition: "RB",
      secondaryPosition: "CB",
      preferredFoot: "RIGHT",
      heightCm: 181,
      weightKg: 76,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Athletic full-back comfortable in a back four or wing-back system.",
      clubHistory: { clubName: "Calder Valley FC", season: "2025/26", level: "Step 5-6 Non-League", apps: 29, goals: 2, assists: 7, cs: 10 },
      achievement: null,
    },
    {
      email: "nina.kowalski@touchline.demo",
      displayName: "Nina Kowalski",
      age: 16,
      region: "Goa",
      nationality: null,
      footballCategory: "WOMENS",
      primaryPosition: "LW",
      secondaryPosition: "CAM",
      preferredFoot: "BOTH",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "NINA2027",
      guardianUserId: guardianClaire.id,
      bio: "Two-footed winger creating chances from either flank.",
      clubHistory: { clubName: "Bristol Rovers Girls RTC", season: "2025/26", level: "Youth Premier", apps: 20, goals: 11, assists: 9, cs: 0 },
      achievement: null,
    },
    {
      email: "tariq.hassan@touchline.demo",
      displayName: "Tariq Hassan",
      age: 21,
      region: "Delhi NCR",
      nationality: "England",
      footballCategory: "MENS",
      primaryPosition: "CAM",
      secondaryPosition: "RW",
      preferredFoot: "LEFT",
      heightCm: 175,
      weightKg: 69,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Creative number 10 operating in half-spaces with sharp final-third passing.",
      clubHistory: { clubName: "Coventry Canal FC", season: "2025/26", level: "Regional Amateur", apps: 27, goals: 12, assists: 13, cs: 0 },
      achievement: null,
    },
    {
      email: "freya.davies@touchline.demo",
      displayName: "Freya Davies",
      age: 25,
      region: "Kerala",
      nationality: "Wales",
      footballCategory: "WOMENS",
      primaryPosition: "GK",
      secondaryPosition: null,
      preferredFoot: "RIGHT",
      heightCm: 178,
      weightKg: 68,
      availability: "NOT_LOOKING",
      consentStatus: "NOT_REQUIRED",
      bio: "Experienced goalkeeper with regional league and cup final appearances.",
      clubHistory: { clubName: "Cardiff Bay Women", season: "2025/26", level: "Semi-Professional", apps: 22, goals: 0, assists: 0, cs: 11 },
      achievement: null,
    },
    {
      email: "oliver.bennett@touchline.demo",
      displayName: "Oliver Bennett",
      age: 16,
      region: "Mumbai & Maharashtra",
      nationality: null,
      footballCategory: "MENS",
      primaryPosition: "CB",
      secondaryPosition: "CDM",
      preferredFoot: "RIGHT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "OLIV2027",
      guardianUserId: guardianClaire.id,
      bio: "Vocal centre-half strong in aerial duels and playing out from the back.",
      clubHistory: { clubName: "Lea Valley U16", season: "2025/26", level: "Youth Premier", apps: 24, goals: 3, assists: 1, cs: 12 },
      achievement: null,
    },
    {
      email: "maya.okafor@touchline.demo",
      displayName: "Maya Okafor",
      age: 22,
      region: "Mumbai & Maharashtra",
      nationality: "England",
      footballCategory: "WOMENS",
      primaryPosition: "RB",
      secondaryPosition: "RW",
      preferredFoot: "RIGHT",
      heightCm: 166,
      weightKg: 59,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "High-energy right-back with strong recovery pace.",
      clubHistory: { clubName: "Greenwich Town Women", season: "2025/26", level: "Step 5-6 Non-League", apps: 23, goals: 1, assists: 6, cs: 8 },
      achievement: null,
    },
    {
      email: "samir.beg@touchline.demo",
      displayName: "Samir Beg",
      age: 18,
      region: "North East India",
      nationality: "England",
      footballCategory: "MENS",
      primaryPosition: "ST",
      secondaryPosition: "LW",
      preferredFoot: "RIGHT",
      heightCm: 183,
      weightKg: 75,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Mobile striker making runs behind high lines; clinical inside the box.",
      clubHistory: { clubName: "Sunderland Wearside U18", season: "2025/26", level: "Academy", apps: 28, goals: 19, assists: 4, cs: 0 },
      achievement: null,
    },
    {
      email: "hannah.clark@touchline.demo",
      displayName: "Hannah Clark",
      age: 17,
      region: "Goa",
      nationality: null,
      footballCategory: "WOMENS",
      primaryPosition: "LB",
      secondaryPosition: "CB",
      preferredFoot: "LEFT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "HANN2027",
      guardianUserId: guardianClaire.id,
      bio: "Natural left-sided defender comfortable stepping into midfield.",
      clubHistory: { clubName: "Exeter Ridge U18", season: "2025/26", level: "Youth Premier", apps: 19, goals: 1, assists: 5, cs: 7 },
      achievement: null,
    },
    {
      email: "daniel.hughes@touchline.demo",
      displayName: "Daniel Hughes",
      age: 26,
      region: "Tamil Nadu",
      nationality: "Wales",
      footballCategory: "MENS",
      primaryPosition: "CDM",
      secondaryPosition: "CB",
      preferredFoot: "RIGHT",
      heightCm: 185,
      weightKg: 81,
      availability: "NOT_LOOKING",
      consentStatus: "NOT_REQUIRED",
      bio: "Tactically disciplined holding midfielder.",
      clubHistory: { clubName: "Kent Invicta FC", season: "2025/26", level: "Semi-Professional", apps: 33, goals: 2, assists: 3, cs: 0 },
      achievement: null,
    },
    {
      email: "ella.murphy@touchline.demo",
      displayName: "Ella Murphy",
      age: 20,
      region: "Bengaluru & Karnataka",
      nationality: "Ireland",
      footballCategory: "WOMENS",
      primaryPosition: "CM",
      secondaryPosition: "CDM",
      preferredFoot: "BOTH",
      heightCm: 169,
      weightKg: 61,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Tempo-setting central midfielder who thrives under pressure.",
      clubHistory: { clubName: "Liverpool Docks Women", season: "2025/26", level: "Step 5-6 Non-League", apps: 25, goals: 5, assists: 9, cs: 0 },
      achievement: null,
    },
    {
      email: "luca.ferrari@touchline.demo",
      displayName: "Luca Ferrari",
      age: 14,
      region: "Goa",
      nationality: null,
      footballCategory: "MENS",
      primaryPosition: "CAM",
      secondaryPosition: "CM",
      preferredFoot: "LEFT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "LUCA2027",
      guardianUserId: guardianClaire.id,
      bio: "Technical U15 playmaker with quick feet and vision.",
      clubHistory: { clubName: "Cheltenham Vale Youth", season: "2025/26", level: "Youth Premier", apps: 21, goals: 9, assists: 12, cs: 0 },
      achievement: null,
    },
    {
      email: "zara.khan@touchline.demo",
      displayName: "Zara Khan",
      age: 23,
      region: "Delhi NCR",
      nationality: "England",
      footballCategory: "WOMENS",
      primaryPosition: "RW",
      secondaryPosition: "LW",
      preferredFoot: "LEFT",
      heightCm: 164,
      weightKg: 57,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Inverted right winger with pace and delivery.",
      clubHistory: { clubName: "Birmingham Canal Women", season: "2025/26", level: "Regional Amateur", apps: 24, goals: 10, assists: 8, cs: 0 },
      achievement: null,
    },
    {
      email: "noah.stewart@touchline.demo",
      displayName: "Noah Stewart",
      age: 21,
      region: "Punjab & Chandigarh",
      nationality: "Scotland",
      footballCategory: "MENS",
      primaryPosition: "LW",
      secondaryPosition: "ST",
      preferredFoot: "RIGHT",
      heightCm: 177,
      weightKg: 71,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Direct wide forward cutting inside onto his stronger right foot.",
      clubHistory: { clubName: "Firth Athletic", season: "2025/26", level: "Semi-Professional", apps: 29, goals: 11, assists: 7, cs: 0 },
      achievement: null,
    },
    {
      email: "grace.evans@touchline.demo",
      displayName: "Grace Evans",
      age: 18,
      region: "North East India",
      nationality: "England",
      footballCategory: "WOMENS",
      primaryPosition: "CB",
      secondaryPosition: "LB",
      preferredFoot: "LEFT",
      heightCm: 173,
      weightKg: 64,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Left-footed centre-back graduating from U18 regional academy.",
      clubHistory: { clubName: "Tees Valley Girls U18", season: "2025/26", level: "Academy", apps: 23, goals: 1, assists: 2, cs: 10 },
      achievement: null,
    },
    {
      email: "callum.foster@touchline.demo",
      displayName: "Callum Foster",
      age: 17,
      region: "Bengaluru & Karnataka",
      nationality: null,
      footballCategory: "MENS",
      primaryPosition: "CM",
      secondaryPosition: "CDM",
      preferredFoot: "RIGHT",
      heightCm: null,
      weightKg: null,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "APPROVED",
      inviteCode: "CALL2027",
      guardianUserId: guardianClaire.id,
      bio: "High-stamina central midfielder looking for U18 development trials.",
      clubHistory: { clubName: "Wigan Borough U18", season: "2025/26", level: "Youth Premier", apps: 26, goals: 5, assists: 6, cs: 0 },
      achievement: null,
    },
    {
      email: "leah.thompson@touchline.demo",
      displayName: "Leah Thompson",
      age: 24,
      region: "Kolkata & West Bengal",
      nationality: "England",
      footballCategory: "WOMENS",
      primaryPosition: "CAM",
      secondaryPosition: "ST",
      preferredFoot: "RIGHT",
      heightCm: 167,
      weightKg: 60,
      availability: "NOT_LOOKING",
      consentStatus: "NOT_REQUIRED",
      bio: "Attacking midfielder with strong link-up play and dead-ball delivery.",
      clubHistory: { clubName: "York Minster Women", season: "2025/26", level: "Step 5-6 Non-League", apps: 20, goals: 8, assists: 11, cs: 0 },
      achievement: null,
    },
    {
      email: "theo.reynolds@touchline.demo",
      displayName: "Theo Reynolds",
      age: 20,
      region: "Mumbai & Maharashtra",
      nationality: "England",
      footballCategory: "MENS",
      primaryPosition: "CB",
      secondaryPosition: "RB",
      preferredFoot: "RIGHT",
      heightCm: 186,
      weightKg: 80,
      availability: "OPEN_TO_TRIALS",
      consentStatus: "NOT_REQUIRED",
      bio: "Quick, aggressive defender seeking Step 4 or Step 5 senior football.",
      clubHistory: { clubName: "Enfield Park Reserves", season: "2025/26", level: "Regional Amateur", apps: 27, goals: 2, assists: 1, cs: 9 },
      achievement: null,
    },
  ];

  const createdPlayers: Array<{
    userId: string;
    profileId: string;
    email: string;
    displayName: string;
    age: number;
    footballCategory: string;
    primaryPosition: string;
    guardianUserId?: string;
  }> = [];

  for (const spec of playerSpecs) {
    const user = await prisma.user.create({
      data: {
        email: spec.email,
        passwordHash: demoPasswordHash,
        role: "PLAYER",
        dateOfBirth: dobFromAge(spec.age),
      },
    });

    const profile = await prisma.playerProfile.create({
      data: {
        userId: user.id,
        displayName: spec.displayName,
        avatarUrl: generateAvatarDataUri(spec.displayName),
        region: spec.region,
        nationality: spec.nationality,
        footballCategory: spec.footballCategory,
        primaryPosition: spec.primaryPosition,
        secondaryPosition: spec.secondaryPosition,
        preferredFoot: spec.preferredFoot,
        heightCm: spec.heightCm,
        weightKg: spec.weightKg,
        availability: spec.availability,
        bio: spec.bio,
        consentStatus: spec.consentStatus,
        inviteCode: "inviteCode" in spec ? spec.inviteCode ?? null : null,
      },
    });

    if ("guardianUserId" in spec && spec.guardianUserId) {
      await prisma.guardianLink.create({
        data: {
          guardianUserId: spec.guardianUserId,
          playerUserId: user.id,
          status: spec.consentStatus === "APPROVED" ? "APPROVED" : "PENDING",
          consentedAt: spec.consentStatus === "APPROVED" ? new Date() : null,
        },
      });
    }

    if (spec.clubHistory) {
      await prisma.careerEntry.create({
        data: {
          playerProfileId: profile.id,
          clubName: spec.clubHistory.clubName,
          season: spec.clubHistory.season,
          competitionLevel: spec.clubHistory.level,
          appearances: spec.clubHistory.apps,
          goals: spec.clubHistory.goals,
          assists: spec.clubHistory.assists,
          cleanSheets: spec.clubHistory.cs,
        },
      });
    }

    if (spec.achievement) {
      const confirmedClub =
        spec.achievement.confirmedByClubIdx !== null
          ? clubs[spec.achievement.confirmedByClubIdx]?.id ?? null
          : null;
      await prisma.achievement.create({
        data: {
          playerProfileId: profile.id,
          title: spec.achievement.title,
          date: daysFromNow(-45),
          description: spec.achievement.description,
          confirmedByClubId: confirmedClub,
        },
      });
    }

    createdPlayers.push({
      userId: user.id,
      profileId: profile.id,
      email: spec.email,
      displayName: spec.displayName,
      age: spec.age,
      footballCategory: spec.footballCategory,
      primaryPosition: spec.primaryPosition,
      guardianUserId: "guardianUserId" in spec ? spec.guardianUserId : undefined,
    });
  }

  // 5. 10 Trials (6 OPEN, 2 DRAFT, 2 CLOSED)
  const trialSpecs = [
    // 0: OPEN - Alderwick First Team Men's (18-28)
    {
      clubIdx: 0,
      squadIdx: 0,
      title: "First Team Midfield & Defensive Trial",
      positionsWanted: "CM,CAM,CDM,CB,RB",
      ageMin: 18,
      ageMax: 28,
      ageGroupLabel: "Senior (18–28)",
      genderCategory: "MENS",
      competitionLevel: "Semi-Professional",
      region: "Mumbai & Maharashtra",
      trialDate: daysFromNow(28),
      trialTime: "19:00",
      venue: "Alderwick Park Pitch 1, East London",
      placesCount: 16,
      deadline: daysFromNow(21),
      whatToBring: "Moulded boots, shin pads, water bottle, reversible training top.",
      status: "OPEN",
    },
    // 1: OPEN - Alderwick U18 Men's (15-17) -> Jayden (15) eligible!
    {
      clubIdx: 0,
      squadIdx: 1,
      title: "U16–U18 Youth Scholars Showcase",
      positionsWanted: "RW,LW,ST,CB,CM",
      ageMin: 15,
      ageMax: 17,
      ageGroupLabel: "U16–U18",
      genderCategory: "MENS",
      competitionLevel: "Youth Premier",
      region: "Mumbai & Maharashtra",
      trialDate: daysFromNow(30),
      trialTime: "10:30",
      venue: "Alderwick Community 3G, East London",
      placesCount: 22,
      deadline: daysFromNow(24),
      whatToBring: "AG/moulded boots, shin pads, guardian emergency contact form.",
      status: "OPEN",
    },
    // 2: OPEN - Tynebank Women's First Team (18-30) -> Chloe (20) eligible!
    {
      clubIdx: 3,
      squadIdx: 0,
      title: "Women's First Team Open Assessment",
      positionsWanted: "ST,RW,LW,CB,CM,CDM",
      ageMin: 18,
      ageMax: 30,
      ageGroupLabel: "Senior (18–30)",
      genderCategory: "WOMENS",
      competitionLevel: "Academy",
      region: "North East India",
      trialDate: daysFromNow(25),
      trialTime: "18:30",
      venue: "Riverside Training Centre, Gateshead",
      placesCount: 18,
      deadline: daysFromNow(18),
      whatToBring: "FG/AG boots, shin pads, dark shorts and socks.",
      status: "OPEN",
    },
    // 3: OPEN - Northgate Rovers First Team (18-27)
    {
      clubIdx: 1,
      squadIdx: 0,
      title: "Step 5 Goalkeeper & Backline Trial",
      positionsWanted: "GK,CB,RB,LB,CM",
      ageMin: 18,
      ageMax: 27,
      ageGroupLabel: "Senior (18–27)",
      genderCategory: "MENS",
      competitionLevel: "Step 5-6 Non-League",
      region: "Bengaluru & Karnataka",
      trialDate: daysFromNow(32),
      trialTime: "19:30",
      venue: "Millfield Ground, Greater Manchester",
      placesCount: 14,
      deadline: daysFromNow(25),
      whatToBring: "Boots, GK gloves (if keeper), shin pads.",
      status: "OPEN",
    },
    // 4: OPEN - Cotswold Athletic Girls U16-U18 (14-17)
    {
      clubIdx: 2,
      squadIdx: 1,
      title: "Girls Pathway Summer Trial",
      positionsWanted: "ANY",
      ageMin: 14,
      ageMax: 17,
      ageGroupLabel: "U15–U18",
      genderCategory: "WOMENS",
      competitionLevel: "Youth Premier",
      region: "Goa",
      trialDate: daysFromNow(35),
      trialTime: "11:00",
      venue: "Meadow Lane Complex, Gloucestershire",
      placesCount: 24,
      deadline: daysFromNow(28),
      whatToBring: "Boots, shin pads, water bottle.",
      status: "OPEN",
    },
    // 5: OPEN - Tynebank Mixed Technical Session (18-25)
    {
      clubIdx: 3,
      squadIdx: 2,
      title: "Pre-Season Attacking Unit ID Day",
      positionsWanted: "ST,CAM,RW,LW",
      ageMin: 18,
      ageMax: 25,
      ageGroupLabel: "U21–Senior",
      genderCategory: "MIXED",
      competitionLevel: "Academy",
      region: "North East India",
      trialDate: daysFromNow(40),
      trialTime: "14:00",
      venue: "Riverside Training Centre, Gateshead",
      placesCount: 20,
      deadline: daysFromNow(33),
      whatToBring: "Match boots, trainers, shin pads.",
      status: "OPEN",
    },
    // 6: DRAFT - Alderwick Women's
    {
      clubIdx: 0,
      squadIdx: 2,
      title: "Women's Mid-Season Recruitment Night",
      positionsWanted: "CM,CB,RB",
      ageMin: 18,
      ageMax: 29,
      ageGroupLabel: "Senior (18–29)",
      genderCategory: "WOMENS",
      competitionLevel: "Semi-Professional",
      region: "Mumbai & Maharashtra",
      trialDate: daysFromNow(45),
      trialTime: "19:30",
      venue: "Alderwick Park Pitch 2, East London",
      placesCount: 12,
      deadline: daysFromNow(38),
      whatToBring: "Boots and shin pads.",
      status: "DRAFT",
    },
    // 7: DRAFT - Bramley Town (Pending Club)
    {
      clubIdx: 4,
      squadIdx: 0,
      title: "Bramley Town Open Pre-Season Trial",
      positionsWanted: "ANY",
      ageMin: 18,
      ageMax: 32,
      ageGroupLabel: "Senior (18–32)",
      genderCategory: "MENS",
      competitionLevel: "Regional Amateur",
      region: "Delhi NCR",
      trialDate: daysFromNow(50),
      trialTime: "18:45",
      venue: "Station Road Pitch, Warwickshire",
      placesCount: 20,
      deadline: daysFromNow(42),
      whatToBring: "Boots and shin pads.",
      status: "DRAFT",
    },
    // 8: CLOSED - Northgate U18
    {
      clubIdx: 1,
      squadIdx: 2,
      title: "Spring U18 Academy Assessment",
      positionsWanted: "LB,CM,ST",
      ageMin: 16,
      ageMax: 17,
      ageGroupLabel: "U17–U18",
      genderCategory: "MENS",
      competitionLevel: "Step 5-6 Non-League",
      region: "Bengaluru & Karnataka",
      trialDate: daysFromNow(-10),
      trialTime: "11:00",
      venue: "Millfield Ground, Greater Manchester",
      placesCount: 18,
      deadline: daysFromNow(-15),
      whatToBring: "Boots and shin pads.",
      status: "CLOSED",
    },
    // 9: CLOSED - Cotswold U15 Boys
    {
      clubIdx: 2,
      squadIdx: 0,
      title: "U15 Boys Technical Assessment",
      positionsWanted: "CAM,CM,CB",
      ageMin: 13,
      ageMax: 15,
      ageGroupLabel: "U14–U15",
      genderCategory: "MENS",
      competitionLevel: "Youth Premier",
      region: "Goa",
      trialDate: daysFromNow(-7),
      trialTime: "10:00",
      venue: "Meadow Lane Complex, Gloucestershire",
      placesCount: 16,
      deadline: daysFromNow(-12),
      whatToBring: "Boots and shin pads.",
      status: "CLOSED",
    },
  ];

  const createdTrials: Array<{ id: string; clubIdx: number; title: string }> = [];
  for (const t of trialSpecs) {
    const club = clubs[t.clubIdx]!;
    const squadId = club.squadIds[t.squadIdx] ?? null;
    const trial = await prisma.trial.create({
      data: {
        clubId: club.id,
        squadId,
        title: t.title,
        positionsWanted: t.positionsWanted,
        ageMin: t.ageMin,
        ageMax: t.ageMax,
        ageGroupLabel: t.ageGroupLabel,
        genderCategory: t.genderCategory,
        competitionLevel: t.competitionLevel,
        region: t.region,
        trialDate: t.trialDate,
        trialTime: t.trialTime,
        venue: t.venue,
        placesCount: t.placesCount,
        deadline: t.deadline,
        whatToBring: t.whatToBring,
        status: t.status,
      },
    });
    createdTrials.push({ id: trial.id, clubIdx: t.clubIdx, title: trial.title });
  }

  // 6. 20 Applications across EVERY status:
  // SUBMITTED(5), SHORTLISTED(4), INVITED(3), ACCEPTED(2), DECLINED(2), REJECTED(2), WITHDRAWN(2) = 20
  const byEmail = (email: string) => {
    const found = createdPlayers.find((p) => p.email === email);
    if (!found) throw new Error(`Missing player ${email}`);
    return found;
  };

  const applicationSpecs: Array<{
    trialIdx: number;
    email: string;
    status: string;
    note: string;
    clubMessage?: string;
  }> = [
    // Trial 0 (Alderwick First Team Men's)
    { trialIdx: 0, email: "liam.callaghan@touchline.demo", status: "SUBMITTED", note: "Played 29 games at RB/CB in Step 5 this season." },
    { trialIdx: 0, email: "theo.reynolds@touchline.demo", status: "SHORTLISTED", note: "Available immediately for midweek evening trials.", clubMessage: "Strong defensive clips — we have shortlisted you for final review." },
    { trialIdx: 0, email: "tariq.hassan@touchline.demo", status: "INVITED", note: "Left-footed CAM looking for Semi-Pro step up.", clubMessage: "Please arrive 20 minutes early at Pitch 1 reception." },
    { trialIdx: 0, email: "daniel.hughes@touchline.demo", status: "WITHDRAWN", note: "Signed extension with current club." },

    // Trial 1 (Alderwick U16-U18 Men's)
    { trialIdx: 1, email: "jayden.cole@touchline.demo", status: "SHORTLISTED", note: "Wide forward from Hackney Marsh Youth.", clubMessage: "Parent/Guardian note: Jayden impressed on film and is shortlisted for U18 Showcase." },
    { trialIdx: 1, email: "oliver.bennett@touchline.demo", status: "INVITED", note: "Playing U16 Youth Premier as CB.", clubMessage: "Parent/Guardian note: Oliver is invited to the 10:30 group session." },
    { trialIdx: 1, email: "callum.foster@touchline.demo", status: "SUBMITTED", note: "Travelling from Bengaluru & Karnataka if selected." },

    // Trial 2 (Tynebank Women's First Team)
    { trialIdx: 2, email: "chloe.hart@touchline.demo", status: "SHORTLISTED", note: "17 goals in 24 games this season.", clubMessage: "Great finishing record — coaches reviewing your footage this week." },
    { trialIdx: 2, email: "amara.mensah@touchline.demo", status: "INVITED", note: "Holding midfielder keen to trial in North East India.", clubMessage: "Invited to Riverside Training Centre at 18:30." },
    { trialIdx: 2, email: "sophie.grant@touchline.demo", status: "ACCEPTED", note: "Experienced CB ready for pre-season.", clubMessage: "Welcome to the trial group — see you at Gateshead." },
    { trialIdx: 2, email: "ella.murphy@touchline.demo", status: "DECLINED", note: "Unable to travel midweek due to university exams." },
    { trialIdx: 2, email: "grace.evans@touchline.demo", status: "SUBMITTED", note: "Left-footed CB stepping up from U18 academy." },

    // Trial 3 (Northgate Rovers First Team)
    { trialIdx: 3, email: "ethan.brooks@touchline.demo", status: "ACCEPTED", note: "14 clean sheets in Step 5 last year.", clubMessage: "Confirmed place for GK assessment." },
    { trialIdx: 3, email: "mason.reid@touchline.demo", status: "SUBMITTED", note: "Available to travel for the right Step 5 club." },
    { trialIdx: 3, email: "liam.callaghan@touchline.demo", status: "REJECTED", note: "Looking for Step 5 opportunity in Bengaluru & Karnataka." },

    // Trial 4 (Cotswold Girls U15-U18)
    { trialIdx: 4, email: "nina.kowalski@touchline.demo", status: "SHORTLISTED", note: "Two-footed winger from Bristol RTC.", clubMessage: "Parent/Guardian note: Nina is shortlisted for Meadow Lane session." },
    { trialIdx: 4, email: "hannah.clark@touchline.demo", status: "SUBMITTED", note: "Left-back/CB available on Sundays." },

    // Trial 5 (Tynebank Mixed Attacking)
    { trialIdx: 5, email: "samir.beg@touchline.demo", status: "DECLINED", note: "Accepted a scholarship offer closer to home." },
    { trialIdx: 5, email: "noah.stewart@touchline.demo", status: "WITHDRAWN", note: "Minor hamstring strain, withdrawing from this session." },

    // Trial 8 (Closed Northgate U18)
    { trialIdx: 8, email: "kieran.omalley@touchline.demo", status: "REJECTED", note: "U17 left-back." },
  ];

  for (const appSpec of applicationSpecs) {
    const trial = createdTrials[appSpec.trialIdx]!;
    const club = clubs[trial.clubIdx]!;
    const player = byEmail(appSpec.email);

    const application = await prisma.application.create({
      data: {
        trialId: trial.id,
        playerProfileId: player.profileId,
        status: appSpec.status,
        note: appSpec.note,
      },
    });

    await prisma.applicationEvent.create({
      data: {
        applicationId: application.id,
        actorUserId: player.userId,
        eventType: "STATUS_CHANGE",
        fromStatus: null,
        toStatus: "SUBMITTED",
        message: "Application submitted.",
      },
    });

    if (appSpec.status !== "SUBMITTED") {
      const isPlayerActor = appSpec.status === "WITHDRAWN" || appSpec.status === "DECLINED" || appSpec.status === "ACCEPTED";
      await prisma.applicationEvent.create({
        data: {
          applicationId: application.id,
          actorUserId: isPlayerActor ? player.userId : club.adminUserId,
          eventType: "STATUS_CHANGE",
          fromStatus: "SUBMITTED",
          toStatus: appSpec.status,
          message: appSpec.clubMessage ?? `Status updated to ${appSpec.status}.`,
          sentToGuardian: Boolean(player.age < 18 && appSpec.clubMessage),
        },
      });
    }
  }

  // 7. Follows & Posts & Notifications & Reports
  const mason = byEmail("mason.reid@touchline.demo");
  const chloe = byEmail("chloe.hart@touchline.demo");
  const jayden = byEmail("jayden.cole@touchline.demo");

  // Mason follows Alderwick United & Tynebank FC; Chloe follows Tynebank FC & Cotswold Athletic
  await prisma.follow.createMany({
    data: [
      { followerUserId: mason.userId, clubId: clubs[0]!.id },
      { followerUserId: mason.userId, clubId: clubs[3]!.id },
      { followerUserId: chloe.userId, clubId: clubs[3]!.id },
      { followerUserId: chloe.userId, clubId: clubs[2]!.id },
      { followerUserId: jayden.userId, clubId: clubs[0]!.id },
    ],
  });

  const post1 = await prisma.post.create({
    data: {
      authorUserId: clubs[0]!.adminUserId,
      clubId: clubs[0]!.id,
      body: "Pre-season recruitment is underway at Alderwick Park. Our First Team and U18 Scholars trial dates are now live — remember, Touchline trials never charge a fee.",
    },
  });

  await prisma.post.create({
    data: {
      authorUserId: clubs[3]!.adminUserId,
      clubId: clubs[3]!.id,
      body: "Tynebank Women's First Team open assessment takes place under the floodlights in Gateshead next month. Looking for hungry forwards and central midfielders.",
    },
  });

  await prisma.post.create({
    data: {
      authorUserId: mason.userId,
      playerProfileId: mason.profileId,
      body: "Finished the 2025/26 Step 5 campaign with 31 appearances, 6 goals and 11 assists. Open to summer trials in Mumbai & Maharashtra.",
    },
  });

  await prisma.post.create({
    data: {
      authorUserId: chloe.userId,
      playerProfileId: chloe.profileId,
      body: "Back in full training after a 17-goal season. Looking forward to the Tynebank Women's First Team assessment.",
    },
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: mason.userId,
        type: "TRIAL_POSTED",
        title: "New trial from Alderwick United",
        body: "Alderwick United published First Team Midfield & Defensive Trial.",
        linkUrl: `/trials/${createdTrials[0]!.id}`,
      },
      {
        userId: chloe.userId,
        type: "APPLICATION_STATUS",
        title: "Application shortlisted",
        body: "Tynebank FC shortlisted your application for Women's First Team Open Assessment.",
        linkUrl: "/applications",
      },
      {
        userId: guardianClaire.id,
        type: "CLUB_MESSAGE",
        title: "Club update for Jayden Cole",
        body: "Alderwick United shortlisted Jayden Cole and sent a message on the U16–U18 Youth Scholars Showcase.",
        linkUrl: "/guardian",
      },
      {
        userId: guardianAnil.id,
        type: "GUARDIAN_CONSENT",
        title: "Consent request pending",
        body: "Ruby Patel (U15) is waiting for your guardian approval before her profile is visible to verified clubs.",
        linkUrl: "/guardian",
      },
    ],
  });

  // Sample open reports for admin queue
  await prisma.report.createMany({
    data: [
      {
        reporterUserId: mason.userId,
        targetType: "POST",
        targetId: post1.id,
        reason: "Duplicate announcement check",
        details: "Sample seeded report to demonstrate the moderation queue.",
        status: "OPEN",
      },
      {
        reporterUserId: chloe.userId,
        targetType: "CLUB",
        targetId: clubs[4]!.id,
        reason: "Unverified club check",
        details: "Confirming Bramley Town verification status before trials open.",
        status: "OPEN",
      },
    ],
  });

  console.log("Seed complete:", {
    clubs: clubs.length,
    players: createdPlayers.length,
    trials: createdTrials.length,
    applications: applicationSpecs.length,
    platformAdmin: platformAdmin.email,
  });
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
