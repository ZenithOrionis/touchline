import { execSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

test.beforeAll(async () => {
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function switchDemoAccount(page: import("@playwright/test").Page, labelPattern: RegExp) {
  await page.getByRole("button", { name: /Demo Switch/i }).click();
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/auth/demo") && res.ok()),
    page.getByRole("button", { name: labelPattern }).click(),
  ]);
}

test.describe("Touchline Core Loop & Safeguarding", () => {
  test("core loop: club posts trial -> player applies -> club shortlists -> player sees update", async ({
    page,
  }) => {
    // 1. Login as verified club admin (Alderwick United)
    await page.goto("/login");
    await page.getByRole("button", { name: /^Alderwick United/i }).click();
    await page.waitForURL("**/club/applicants");

    // 2. Create and publish a new trial
    await page.goto("/trials/new");
    await page.fill("#trial-title", "E2E Midfield Assessment");
    await page.fill("#trial-age-min", "18");
    await page.fill("#trial-age-max", "28");
    await page.fill("#trial-age-label", "Senior (18-28)");
    await page.fill("#trial-date", "2027-03-20");
    await page.fill("#trial-time", "19:00");
    await page.fill("#trial-venue", "Alderwick Stadium");
    await page.fill("#trial-places", "14");
    await page.fill("#trial-deadline", "2027-03-10");
    await page.getByRole("button", { name: "CM", exact: true }).click();
    await page.getByRole("button", { name: "Save Trial" }).click();

    await page.waitForURL(/\/trials\/(?!new)[^/]+$/);
    const trialUrl = page.url();
    await expect(page.getByText("E2E Midfield Assessment")).toBeVisible();
    await expect(page.getByText(/Zero-Fee Trial Policy/i)).toBeVisible();

    // 3. Switch to adult player (Mason Reid) and apply
    await switchDemoAccount(page, /^Mason Reid/i);
    await page.goto(trialUrl);
    await expect(page.getByText(/Eligible to apply/i)).toBeVisible();
    await page.fill("#apply-note", "Ready for E2E assessment.");
    await page.getByRole("button", { name: "Submit Application" }).click();
    await page.waitForURL("**/applications");
    await expect(page.getByText("E2E Midfield Assessment")).toBeVisible();
    await expect(page.getByText("Submitted", { exact: true }).first()).toBeVisible();

    // 4. Switch back to Alderwick United and shortlist Mason
    await switchDemoAccount(page, /^Alderwick United/i);
    await page.goto("/club/applicants");
    const row = page.locator("tr", { hasText: "E2E Midfield Assessment" }).filter({
      hasText: "Mason Reid",
    });
    await row.getByRole("button", { name: "Shortlist" }).click();
    await expect(row.getByText("Shortlisted")).toBeVisible();

    // 5. Switch back to Mason Reid and verify Shortlisted status
    await switchDemoAccount(page, /^Mason Reid/i);
    await page.goto("/applications");
    const appCard = page.locator("div", { hasText: "E2E Midfield Assessment" }).first();
    await expect(appCard.getByText("Shortlisted").first()).toBeVisible();
  });

  test("safeguarding & server permissions: minor invisibility, unverified club block, cross-club isolation", async ({
    page,
    request,
  }) => {
    const jayden = await prisma.playerProfile.findFirstOrThrow({
      where: { user: { email: "jayden.cole@touchline.demo" } },
    });
    const ruby = await prisma.playerProfile.findFirstOrThrow({
      where: { user: { email: "ruby.patel@touchline.demo" } },
    });
    const alderwickApp = await prisma.application.findFirstOrThrow({
      where: { trial: { club: { slug: "alderwick-united" } } },
    });
    const mensTrial = await prisma.trial.findFirstOrThrow({
      where: { club: { slug: "alderwick-united" }, genderCategory: "MENS", status: "OPEN" },
    });

    // 1. Visitor cannot reach a minor's profile by typing its URL
    await page.goto(`/players/${jayden.id}`);
    await expect(page.getByText("Profile Unavailable")).toBeVisible();
    await expect(page.getByText("Jayden Cole")).toHaveCount(0);

    // 2. Unverified/pending club (Bramley Town) cannot publish a trial or search players
    await page.goto("/login");
    await page.getByRole("button", { name: /^Bramley Town/i }).click();
    await page.waitForURL("**/club/applicants");
    await page.goto("/players/search");
    await expect(page.getByText("Verified Club Access Required")).toBeVisible();

    const publishRes = await page.request.post("/api/trials", {
      data: {
        title: "Blocked Unverified Trial",
        positionsWanted: ["CM"],
        ageMin: 18,
        ageMax: 25,
        ageGroupLabel: "Senior",
        genderCategory: "MENS",
        competitionLevel: "Regional Amateur",
        region: "Delhi NCR",
        trialDate: "2027-04-10",
        trialTime: "19:00",
        venue: "Station Road",
        placesCount: 15,
        deadline: "2027-04-01",
        whatToBring: "Boots",
        status: "OPEN",
      },
    });
    expect(publishRes.status()).toBe(403);

    // 3. Verified club (Alderwick) cannot see pending minor Ruby Patel
    await page.goto("/login");
    await page.getByRole("button", { name: /^Alderwick United/i }).click();
    await page.waitForURL("**/club/applicants");
    await page.goto(`/players/${ruby.id}`);
    await expect(page.getByText("Profile Unavailable")).toBeVisible();
    await page.goto("/players/search");
    await expect(page.getByText("Ruby Patel")).toHaveCount(0);

    // 4. Club A (Northgate Rovers) cannot mutate Club B's (Alderwick) applicant
    await page.goto("/login");
    await page.getByRole("button", { name: /^Northgate Rovers/i }).click();
    await page.waitForURL("**/club/applicants");
    const crossClubRes = await page.request.patch(
      `/api/applications/${alderwickApp.id}/status`,
      { data: { status: "REJECTED" } }
    );
    expect(crossClubRes.status()).toBe(403);

    // 5. Pending minor (Ruby Patel) cannot apply to a trial (rejected by server)
    await page.goto("/login");
    await page.getByRole("button", { name: /^Ruby Patel/i }).click();
    await page.waitForURL("**/feed");
    const ineligibleRes = await page.request.post(`/api/trials/${mensTrial.id}/apply`, {
      data: { note: "Should be blocked" },
    });
    expect(ineligibleRes.status()).toBe(403);

    // Check API response directly without auth for visitor sanity
    const visitorSearch = await request.get("/api/players/search");
    expect(visitorSearch.status()).toBe(401);
  });

  test("responsive layouts at 375px and 1440px have no horizontal overflow", async ({
    page,
  }) => {
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto("/");
      const overflowHome = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowHome).toBe(false);

      await page.goto("/trials");
      const overflowTrials = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowTrials).toBe(false);
    }
  });
});
