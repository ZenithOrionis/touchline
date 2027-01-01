import { NextResponse } from "next/server";
import { prisma } from "./db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimitBucketState {
  count: number;
  resetAtMs: number;
}

export interface RateLimitStore {
  increment(
    key: string,
    windowMs: number,
    nowMs: number
  ): Promise<RateLimitBucketState>;
}

/**
 * In-memory fixed-window bucket store used in unit tests and as a resilience fallback
 * when Postgres is unavailable.
 */
export function createMemoryRateLimitStore(): RateLimitStore {
  const buckets = new Map<string, RateLimitBucketState>();

  return {
    async increment(key: string, windowMs: number, nowMs: number) {
      if (buckets.size > 5000) {
        for (const [k, entry] of buckets.entries()) {
          if (entry.resetAtMs <= nowMs) buckets.delete(k);
        }
      }
      const existing = buckets.get(key);
      if (!existing || existing.resetAtMs <= nowMs) {
        const fresh = { count: 1, resetAtMs: nowMs + windowMs };
        buckets.set(key, fresh);
        return fresh;
      }
      const next = { count: existing.count + 1, resetAtMs: existing.resetAtMs };
      buckets.set(key, next);
      return next;
    },
  };
}

const fallbackMemoryStore = createMemoryRateLimitStore();

/**
 * Serverless-safe distributed Postgres rate limit store backed by `RateLimitBucket`.
 */
export const postgresRateLimitStore: RateLimitStore = {
  async increment(key: string, windowMs: number, nowMs: number) {
    const nextResetAt = new Date(nowMs + windowMs);
    const nowDate = new Date(nowMs);

    try {
      const rows = await prisma.$queryRaw<
        Array<{ count: number; resetAt: Date | string }>
      >`
        INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
        VALUES (${key}, 1, ${nextResetAt})
        ON CONFLICT ("key") DO UPDATE
        SET
          "count" = CASE
            WHEN "RateLimitBucket"."resetAt" <= ${nowDate} THEN 1
            ELSE "RateLimitBucket"."count" + 1
          END,
          "resetAt" = CASE
            WHEN "RateLimitBucket"."resetAt" <= ${nowDate} THEN ${nextResetAt}
            ELSE "RateLimitBucket"."resetAt"
          END
        RETURNING "count", "resetAt"
      `;

      // Opportunistically purge expired rows (~2% of calls) so the bucket table stays small.
      if (Math.random() < 0.02) {
        void prisma.$executeRaw`
          DELETE FROM "RateLimitBucket"
          WHERE "resetAt" < ${nowDate}
        `.catch(() => undefined);
      }

      const row = rows[0];
      if (!row) {
        return fallbackMemoryStore.increment(key, windowMs, nowMs);
      }
      const resetAtMs =
        row.resetAt instanceof Date
          ? row.resetAt.getTime()
          : new Date(row.resetAt).getTime();

      return {
        count: Number(row.count),
        resetAtMs,
      };
    } catch (err) {
      console.error("Postgres rate limiter fallback triggered:", err);
      return fallbackMemoryStore.increment(key, windowMs, nowMs);
    }
  },
};

export async function consumeRateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
  store?: RateLimitStore;
  nowMs?: number;
}): Promise<RateLimitResult> {
  const nowMs = options.nowMs ?? Date.now();
  const store = options.store ?? postgresRateLimitStore;
  const state = await store.increment(options.key, options.windowMs, nowMs);

  const allowed = state.count <= options.limit;
  const remaining = Math.max(0, options.limit - state.count);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((state.resetAtMs - nowMs) / 1000)
  );

  return { allowed, remaining, retryAfterSeconds };
}

export function rateLimitResponse(
  retryAfterSeconds: number,
  message = "Too many requests. Please wait a moment and try again."
): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
        "Cache-Control": "no-store",
      },
    }
  );
}
