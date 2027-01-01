import { describe, expect, it } from "vitest";
import {
  consumeRateLimit,
  createMemoryRateLimitStore,
  rateLimitResponse,
} from "@/lib/rate-limit";

describe("Rate limiter", () => {
  it("enforces request limits within a window and resets after window expiration", async () => {
    const store = createMemoryRateLimitStore();
    const key = "login:203.0.113.5";
    const windowMs = 60_000;
    const t0 = 1_700_000_000_000;

    const first = await consumeRateLimit({ key, limit: 2, windowMs, store, nowMs: t0 });
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);

    const second = await consumeRateLimit({
      key,
      limit: 2,
      windowMs,
      store,
      nowMs: t0 + 1_000,
    });
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);

    const blocked = await consumeRateLimit({
      key,
      limit: 2,
      windowMs,
      store,
      nowMs: t0 + 10_000,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(49);

    const afterReset = await consumeRateLimit({
      key,
      limit: 2,
      windowMs,
      store,
      nowMs: t0 + windowMs + 1,
    });
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.remaining).toBe(1);
  });

  it("isolates buckets by key and returns proper HTTP 429 response headers", async () => {
    const store = createMemoryRateLimitStore();
    await consumeRateLimit({ key: "ip:1", limit: 1, windowMs: 30_000, store, nowMs: 1000 });
    const otherKey = await consumeRateLimit({
      key: "ip:2",
      limit: 1,
      windowMs: 30_000,
      store,
      nowMs: 1000,
    });
    expect(otherKey.allowed).toBe(true);

    const res = rateLimitResponse(42, "Slow down");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("42");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe("Slow down");
  });
});
