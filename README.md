# Touchline — Football Career & Trial Network

Touchline is a professional network for association football (soccer). Verified clubs manage organisation pages and publish trials; players build a scouting card and football CV, share achievements, connect with friends, and apply to eligible trials with youth safeguarding built in.

## Quick Start (Supabase PostgreSQL)

1. Copy `.env.example` to `.env` with your Supabase **Transaction pooler** (`DATABASE_URL`), **Direct/Session pooler** (`DIRECT_URL`), strong random `SESSION_SECRET`, and Supabase Auth keys for Google OAuth.
2. Run:

```bash
npm install && npm run setup && npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- `npm run setup` runs `prisma generate && prisma db push`.
- All tables in `public` have Row Level Security enabled in Supabase with `anon`/`authenticated` privileges revoked so data is accessed exclusively through Next.js server routes and Prisma.

## Safeguarding & Permission Rules Enforced on Server

- **Age gate at sign-up**: Under-13s are blocked. Ages 13–17 start in `PENDING` guardian consent.
- **Dynamic age calculation**: Age is never stored; it is calculated from `dateOfBirth` at request time (and on `trialDate` for trial eligibility).
- **Minor visibility & redaction**: Unconsented minors remain hidden until guardian approval. Consented minors are visible only to verified clubs, their linked guardian, themselves, and platform admins, and never expose DOB, contact details, nationality, height, weight, or exact address.
- **Mutual-friend & trial messaging**: Players, clubs, and friends who follow each other can direct message on `/messages`. Club messages about under-18 trial applications continue to notify and route to the linked guardian.
- **Club verification & isolation**: Unverified/pending clubs cannot publish open trials, search players, or view applicants. Clubs cannot view or mutate another club's applicants.
- **Zero-fee trials**: Trials have no fee field and display an explicit warning not to pay anyone for a trial.

## Testing & Verification

```bash
npm test
npm run build
```
