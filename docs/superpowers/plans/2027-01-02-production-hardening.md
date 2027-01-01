# Touchline Production Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden Touchline across security, safeguarding, concurrency safety, rate limiting, linting, error resilience, query efficiency, and automated Vitest coverage without adding paid external services or degrading media quality.

**Architecture:** Introduce lightweight foundational security & resilience modules (`src/lib/http.ts`, `src/lib/image-sniff.ts`, `src/lib/rate-limit.ts`) backed by Vitest unit/route tests, pair them with ESLint 9 flat config and Next.js security headers/CSRF origin middleware, then wire atomic transactions, safeguarding enforcement, upload authorization fixes, `/api/health`, `global-error.tsx`, and N+1/query optimizations across API routes and SSR pages.

**Tech Stack:** Next.js 15 App Router, TypeScript strict mode, Prisma 6.5 (Supabase PostgreSQL), ESLint 9 + eslint-config-next, Vitest 3, Zod.

**Spec:** Derived from `AGENTS.md` + Production & Security Audit (`2027-01-01`).

## Global Constraints

- Follow `AGENTS.md` safeguarding rules: block under-13s; keep 13–17 consent gate (`PENDING` / `APPROVED` / `WITHDRAWN`); never leak minor DOB/email/city/school/nationality/height/weight; allow mutual-friend DMs including consented/active minors while blocking withdrawn minors; enforce server-side club verification and ownership.
- Zero paid third-party APIs or external Redis dependencies (use Supabase Postgres + in-process fallbacks only).
- Preserve original uploaded photo quality cleanly — inspect image magic bytes without lossy compression/re-encoding.
- Run every test via TDD (`RED` -> `GREEN` -> `REFACTOR`) before finishing each task.
- Never extrapolate test or lint output; verify all checks (`npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`) after the final edit.

## Review Focus

- Malformed JSON or empty body sent to any mutating API route (including admin & guardian routes) must return HTTP `400`, never HTTP `500` or uncaught exceptions.
- Spoofed image upload (e.g., HTML/SVG bytes labeled `image/png`, or 0-byte upload, or stored XSS `data:image/svg+xml` payload) must be rejected with HTTP `400` before DB write.
- Cross-origin mutating `/api/*` request with mismatched `Origin`/`Referer` header must be rejected with HTTP `403`.
- Concurrent trial applications / `ACCEPTED` status transitions exceeding `placesCount` or duplicating `(trialId, playerProfileId)` must return HTTP `409`, never oversubscribe places or crash with `500`.
- Unconsented/withdrawn minor avatars, post photos, DM images, or direct-message interactions must remain inaccessible (`403`/`404`) and never served with long-lived `public` cache headers.

---

### Task 1: Non-Interactive ESLint 9 Configuration

**Files:**
- Create: `eslint.config.mjs`
- Modify: any files failing `npm run lint`

**Interfaces:**
- Produces: runnable `npm run lint` exiting `0` in non-interactive shells.

- [ ] **Step 1: Create `eslint.config.mjs` using Next.js ESLint 9 FlatCompat**
- [ ] **Step 2: Run `npm run lint` and inspect all reported warnings/errors**
- [ ] **Step 3: Fix reported lint issues cleanly without suppressing real bugs**
- [ ] **Step 4: Re-run `npm run lint` and verify `0` errors**

---

### Task 2: HTTP Hardening, Validation Bounds & Security Headers (`http.ts`, `validation.ts`, `middleware.ts`, `next.config.ts`)

**Files:**
- Create: `src/lib/http.ts`
- Create: `src/middleware.ts`
- Modify: `src/lib/validation.ts`
- Modify: `next.config.ts`
- Test: `tests/unit/security-http-validation.test.ts`

**Interfaces:**
- `parseJsonBody(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }>`
- `getClientIp(request: Request): string`
- `isAllowedSameOriginRequest(request: Request): boolean`
- Updated `signupSchema` / `loginSchema` (max password length `128`), DOB min year `1920` & `<= today`, hardened `optionalAvatarOrCrestUrl`, `guardianLinkSchema` supporting 6–12 hex invite codes.

- [ ] **Step 1: Write failing Vitest tests in `tests/unit/security-http-validation.test.ts`**
- [ ] **Step 2: Run `npx vitest run tests/unit/security-http-validation.test.ts` -> verify RED**
- [ ] **Step 3: Implement `src/lib/http.ts`, update `src/lib/validation.ts`, add `src/middleware.ts` and CSP/HSTS headers in `next.config.ts`**
- [ ] **Step 4: Run `npx vitest run tests/unit/security-http-validation.test.ts` -> verify GREEN**

---

### Task 3: Postgres + In-Memory Rate Limiting (`RateLimitBucket` & `rate-limit.ts`)

**Files:**
- Modify: `prisma/schema.prisma` (add `RateLimitBucket` model)
- Apply Supabase migration `add_rate_limit_bucket` (RLS enabled, private to server role)
- Create: `src/lib/rate-limit.ts`
- Modify: rate-limited routes (`auth/login`, `auth/signup`, `auth/google/complete`, `guardian/link`, `upload`, `posts`, `posts/[id]/comments`, `messages/with/[userId]`, `reports`)
- Test: `tests/unit/rate-limit.test.ts`

**Interfaces:**
- `consumeRateLimit(options: { key: string; limit: number; windowMs: number; store?: RateLimitStore }): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }>`
- `rateLimitResponse(retryAfterSeconds: number, message?: string): NextResponse`

- [ ] **Step 1: Write failing Vitest tests in `tests/unit/rate-limit.test.ts`**
- [ ] **Step 2: Run `npx vitest run tests/unit/rate-limit.test.ts` -> verify RED**
- [ ] **Step 3: Apply Supabase migration `add_rate_limit_bucket` & update `prisma/schema.prisma`, implement `src/lib/rate-limit.ts`, wire limits across sensitive routes**
- [ ] **Step 4: Run `npx vitest run tests/unit/rate-limit.test.ts` -> verify GREEN**

---

### Task 4: Image Magic-Byte Sniffing & Media Access/Cleanup Hardening

**Files:**
- Create: `src/lib/image-sniff.ts`
- Modify: `src/app/api/upload/route.ts`
- Modify: `src/app/api/uploads/[filename]/route.ts`
- Modify: `src/app/api/profile/route.ts`, `src/app/api/profile/achievements/[id]/route.ts`, `src/app/api/club/route.ts`
- Test: `tests/unit/image-sniff.test.ts`, `tests/unit/uploads-route.test.ts`

**Interfaces:**
- `sniffImageMimeType(buffer: Buffer): "image/png" | "image/jpeg" | "image/webp" | null`
- Verified PNG/JPEG/WebP upload check + non-zero size + `Post` / `UploadedFile.uploadedById` safeguarding check + `no-store` for restricted media + orphan cleanup.

- [ ] **Step 1: Write failing Vitest tests in `tests/unit/image-sniff.test.ts` and `tests/unit/uploads-route.test.ts`**
- [ ] **Step 2: Run `npx vitest run tests/unit/image-sniff.test.ts tests/unit/uploads-route.test.ts` -> verify RED**
- [ ] **Step 3: Implement `src/lib/image-sniff.ts`, harden `upload` / `uploads/[filename]`, wire orphan cleanup**
- [ ] **Step 4: Run tests -> verify GREEN**

---

### Task 5: Safeguarding, OAuth Host Security, Concurrency & Safe Route Parsing

**Files:**
- Modify: `src/lib/permissions.ts`
- Modify: `src/lib/signup-service.ts`
- Modify: `src/app/api/auth/google/callback/route.ts`
- Modify: `src/app/api/guardian/link/route.ts`
- Modify: `src/app/api/players/[id]/follow/route.ts`
- Modify: `src/app/api/clubs/[slug]/follow/route.ts`
- Modify: `src/app/api/posts/[id]/like/route.ts`
- Modify: `src/app/api/trials/route.ts`, `src/app/api/trials/[id]/route.ts`
- Modify: `src/app/api/trials/[id]/apply/route.ts`, `src/app/api/applications/[id]/status/route.ts`
- Modify remaining mutating & GET routes to use `parseJsonBody` and clean `try/catch` (`admin/*`, `auth/*`, `club/*`, `profile/*`, `posts/*`, `messages/*`, `reports`, `clubs/[slug]/connections`, `players/[id]/connections`, `notifications`)
- Test: `tests/unit/permissions-and-hardening.test.ts` (extending safeguarding/oauth/capacity tests)

**Interfaces:**
- `resolveSafeOAuthOrigin(request: NextRequest, envOrigins?: string[]): string`
- Atomic `$transaction` capacity guard in trial apply/status acceptance returning `409` when full or duplicate.
- 40-bit minor invite codes (`TL` + 10 uppercase hex chars) + guardian links starting `PENDING` until explicitly confirmed, and withdrawn-consent blocks on follow/DM.

- [ ] **Step 1: Write failing Vitest tests for OAuth origin allowlist, withdrawn-minor DM/follow blocking, and route hardening**
- [ ] **Step 2: Run tests -> verify RED**
- [ ] **Step 3: Implement permission, OAuth, guardian, atomic transaction, `squadId` ownership, and `parseJsonBody` fixes**
- [ ] **Step 4: Run tests -> verify GREEN**

---

### Task 6: Resilience (`/api/health`, `global-error.tsx`) & Query Performance

**Files:**
- Create: `src/app/api/health/route.ts`
- Create: `src/app/global-error.tsx`
- Modify: `src/app/error.tsx`
- Modify: `src/app/trials/page.tsx`, `src/app/clubs/page.tsx`, `src/app/players/search/page.tsx`, `src/app/api/players/search/route.ts`, `src/app/admin/page.tsx`, `src/app/guardian/page.tsx`, `src/app/api/posts/route.ts`, `src/app/api/admin/clubs/[id]/verify/route.ts`, `src/app/api/trials/route.ts`, `src/app/players/[id]/page.tsx`
- Test: `tests/unit/health-and-queries.test.ts`

**Interfaces:**
- `GET /api/health` returning `{ status: "ok" | "degraded", db: "up" | "down", timestamp: string }` with HTTP `200` or `503`.

- [ ] **Step 1: Write failing Vitest test for `/api/health` (DB up -> 200, DB down -> 503) and date parsing guard**
- [ ] **Step 2: Run test -> verify RED**
- [ ] **Step 3: Implement `/api/health`, `global-error.tsx`, sanitized `error.tsx`, `createMany` notification batching, query `take` bounds, valid `?dateFrom=` parsing, and duplicate query removal**
- [ ] **Step 4: Run `npx vitest run` -> verify GREEN**
