# Touchline — Football Career & Trial Network (Prototype)

Touchline is a prototype professional network for association football (soccer). Clubs manage organisation pages and publish trials; players build a scouting card and football CV, share achievements, and apply to eligible trials with youth safeguarding built in.

## Quick Start (Supabase PostgreSQL)

1. Copy `.env.example` to `.env` (or update `.env`) with your Supabase **Transaction pooler** (`DATABASE_URL`, with `?pgbouncer=true&connection_limit=1`) and **Session pooler / Direct** (`DIRECT_URL`) connection strings from the Supabase Dashboard **Connect** panel for project `etqaghwamlhnbyhqvnhg`.
2. Run:

```bash
npm install && npm run setup && npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- `npm run setup` runs `prisma generate && prisma db push && npx tsx prisma/seed.ts`.
- All 15 tables in `public` have Row Level Security enabled in Supabase with `anon`/`authenticated` privileges revoked so data is accessed exclusively through the Next.js server routes and Prisma.

## Demo Accounts

All seeded accounts share the password **`Touchline2027!`** and are accessible in one click from the **Demo Switch** drawer in the header or the **Demo Login Switcher** on `/login`:

| Account | Role | Notes |
|---|---|---|
| `mason.reid@touchline.demo` | Player (22 · CM) | Public adult profile, open to trials |
| `chloe.hart@touchline.demo` | Player (20 · Women's ST) | Adult women's striker |
| `jayden.cole@touchline.demo` | Minor Player (U16 · RW) | Guardian-approved; visible to verified clubs only |
| `ruby.patel@touchline.demo` | Minor Player (U15 · CM) | Pending consent; invisible & blocked from applying (Invite code: `RUBY2027`) |
| `claire.cole@touchline.demo` | Guardian | Approved guardian for Jayden Cole; sees club messages |
| `anil.patel@touchline.demo` | Guardian | Linked guardian with pending consent for Ruby Patel |
| `alderwick.admin@touchline.demo` | Verified Club Admin | Alderwick United (can publish trials, review applicants, scout players) |
| `northgate.admin@touchline.demo` | Verified Club Admin | Northgate Rovers (second verified club) |
| `bramley.admin@touchline.demo` | Pending Club Admin | Bramley Town (blocked from publishing trials & searching players) |
| `admin@touchline.demo` | Platform Admin | Club verification, report queue, account suspension |

## Safeguarding & Permission Rules Enforced on Server

- **Age gate at sign-up**: Under-13s are blocked. Ages 13–17 start in `PENDING` guardian consent.
- **Dynamic age calculation**: Age is never stored; it is calculated from `dateOfBirth` at request time (and on `trialDate` for trial eligibility).
- **Minor visibility & redaction**: Unconsented minors are completely invisible. Consented minors are visible only to verified clubs, their linked guardian, themselves, and platform admins. Minor profiles never expose DOB, contact details, nationality, height, weight, or exact address.
- **No private messaging with minors**: No DM chat exists; club messages on applications are routed to the linked guardian while remaining readable on the player's application timeline.
- **Club verification & isolation**: Unverified/pending clubs cannot publish open trials, search players, or view applicants. Clubs cannot view or mutate another club's applicants.
- **Zero-fee trials**: Trials have no fee field and display an explicit warning not to pay anyone for a trial.

## Testing

```bash
# Unit tests (age/safeguarding, permissions, trial eligibility)
npm test

# End-to-end Playwright suite (core loop + safeguarding + 375px/1440px layouts)
npm run test:e2e
```

## Known Prototype Limitations

- **Fictional data & stubbed verification**: Club verification and guardian linking (invite code) are in-app stubs without identity documents, DBS checks, or email/SMS verification.
- **Local storage & SQLite**: Uploaded images are saved locally under `storage/uploads/` (served behind `/api/uploads/[filename]` safeguarding checks) and data lives in local SQLite.
- **Demo switcher**: Enabled directly in the UI for prototype testing; must be removed before any real deployment.
