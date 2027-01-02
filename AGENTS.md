# Touchline — Engineering & Safeguarding Guide (`AGENTS.md`)

## 1. Product & Scope
- **Touchline** is a professional network for association football (soccer): clubs manage organisation pages and publish trials; players build a football CV, share achievements, and apply.
- Core end-to-end loop: **Player builds profile → club posts a trial → player applies → club reviews and shortlists → player sees the status change.**
- Stay strictly within scope: no payments, no real identity/club verification, no SMS delivery, no live chat, no agents/transfers, no video file uploads (video is link-only), no match stats imports, no native apps, no ranking/recommendation algorithms. Email delivery is used strictly for HTML sign-up OTP verification via SMTP.

## 2. Tech Stack & Conventions
- **Framework**: Next.js (App Router) with TypeScript in strict mode (`"strict": true`).
- **Styling & UI**: Tailwind CSS + shadcn/ui-style accessible components.
  - Identity: Dark pitch green (`#0B2B1E`, `#103828`), off-white (`#F7F7F4`), bright pitch lime accent (`#A3E635` / `#84CC16` with dark ink `#071E14` on accent buttons), strong condensed headings + readable sans body. Do NOT copy LinkedIn's layout or branding.
  - Mobile-first (`375px`) with desktop-grade club applicant tables (`1440px`).
  - Every interactive view must handle empty, loading, and error states, visible focus rings, labelled inputs, and accessible contrast.
- **Database**: Prisma with Supabase PostgreSQL (`prisma/schema.prisma`, `provider = "postgresql"` using pooled `DATABASE_URL` and `DIRECT_URL`), with Row Level Security enabled on all `public` tables to block direct PostgREST `anon`/`authenticated` access while Next.js server routes enforce RBAC and safeguarding via Prisma.
- **Auth**: Cookie-session auth (`scrypt` password hashes + HMAC-signed HTTP-only cookie + `sessionVersion` check against `User`), SMTP HTML OTP email verification for new email/password sign-ups (`nodemailer` + `PendingSignupVerification`), and Google OAuth via Supabase Auth.
- **Validation**: Zod validation on every write endpoint (`src/lib/validation.ts`).
- **Media**: Local file storage in `storage/uploads/` served via `/api/uploads/[filename]` with safeguarding checks. Seeded avatars and crests use deterministic inline SVGs/initials (no external URLs or real people/clubs).
- **Scripts**: Must run locally via `npm install && npm run setup && npm run dev`.
- **Testing**: Vitest for age/safeguarding, permissions, and eligibility unit tests.

## 3. Role & Permission Rules (Enforce on Server)
Never rely on UI button hiding alone; enforce every rule in server components, route handlers, and `src/lib/permissions.ts`:
- **Visitor** (unauthenticated): Browse public club pages and open trials only. Cannot view minor profiles.
- **Player**: Edit own profile, post achievements/feed updates (adult only for public feed), follow clubs, apply to eligible trials, track/withdraw/accept/decline own applications.
- **Guardian**: Link minor via invite code, approve or withdraw consent for linked under-18 players, view linked minor's applications and club messages.
- **Club Admin**: Manage own club page & squads, create trials, publish/close own trials (only if club is `VERIFIED`), review own club's applicants (never another club's), search consented players (only if club is `VERIFIED`), send application messages (routed to guardian for minors).
- **Platform Admin**: Verify/unverify clubs, review/resolve reports, suspend/unsuspend accounts (invalidating sessions via `sessionVersion`).

## 4. Safeguarding Rules (Mandatory from Phase 1)
1. **DOB at sign-up & <13 block**: Always require `dateOfBirth` at sign-up. Block anyone under 13 from registering. Guardians, Club Admins, and Platform Admins must be 18+.
2. **Age calculation**: Never store `age`. Always compute age from `dateOfBirth` at request time (`src/lib/age.ts`). Trial eligibility uses the player's age **on `trial.trialDate`**.
3. **Guardian consent gate (13–17)**: Players aged 13–17 start with `consentStatus = "PENDING"`. Until a linked guardian sets `"APPROVED"`, the minor's profile is completely invisible to everyone (except themselves, their linked guardian, and platform admins handling reports) and they cannot apply to trials. Withdrawing consent sets `"WITHDRAWN"`, hides the profile again, blocks applications, and withdraws active applications.
4. **Minor PII redaction**: Never expose a minor's `dateOfBirth`, email/contact details, school, or precise city/location. Only expose **age group** (e.g., `U16`) and **region**. Omit adult-only optional fields (`nationality`, `heightCm`, `weightKg`) when serializing a minor profile.
5. **Minor profile visibility**: Minor profiles (once guardian-approved) are visible **only** to `VERIFIED` clubs (plus the minor themselves, their linked guardian, and platform admins). Visitors, other players, and unverified/pending clubs MUST receive `403`/`404` when requesting a minor's profile URL or uploaded photo.
6. **Application & direct messaging**: Direct messaging on `/messages` is enabled for mutual friends (both users follow each other) across authenticated accounts, including minors. Club messages on an application are stored on `ApplicationEvent`; for minor players, notifications go to the linked **guardian**, while the minor player has read-only access on their application timeline.
7. **Club verification gate**: Only clubs with `verificationStatus === "VERIFIED"` can publish trials (`OPEN`), search players, or view applicant details.
8. **Reporting**: Every player profile, club page, post, and trial has a **Report** action feeding the `/admin` moderation queue.
9. **No trial fees**: Trials have no fee field. Display an explicit notice telling players **not to pay anyone for a trial** on trial creation, trial detail, and application forms.
