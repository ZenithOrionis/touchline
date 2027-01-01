import { describe, expect, it } from "vitest";
import { parseOptionalDateParam } from "@/lib/http";
import { buildHealthResponse } from "@/lib/health";
import { getAgeGroupLabel, getDobBoundsForAgeGroup } from "@/lib/age";

describe("Safe URL date parsing", () => {
  it("parses valid dates and safely ignores invalid date query strings", () => {
    const valid = parseOptionalDateParam("2027-03-15");
    expect(valid).toBeInstanceOf(Date);
    expect(valid?.toISOString().startsWith("2027-03-15")).toBe(true);

    expect(parseOptionalDateParam("invalid-date")).toBeUndefined();
    expect(parseOptionalDateParam("")).toBeUndefined();
    expect(parseOptionalDateParam(undefined)).toBeUndefined();
  });
});

describe("Health readiness evaluator", () => {
  it("returns 200 ok when DB check passes and 503 degraded without leaking errors when DB fails", async () => {
    const healthy = await buildHealthResponse(async () => undefined);
    expect(healthy.status).toBe(200);
    const okBody = (await healthy.json()) as {
      status: string;
      db: string;
      timestamp: string;
    };
    expect(okBody.status).toBe("ok");
    expect(okBody.db).toBe("up");
    expect(typeof okBody.timestamp).toBe("string");

    const degraded = await buildHealthResponse(async () => {
      throw new Error("FATAL: password authentication failed for postgres://secret@host");
    });
    expect(degraded.status).toBe(503);
    const rawText = await degraded.text();
    expect(rawText).not.toContain("postgres://");
    expect(rawText).not.toContain("password");
    const errBody = JSON.parse(rawText) as { status: string; db: string };
    expect(errBody.status).toBe("degraded");
    expect(errBody.db).toBe("down");
  });
});

describe("Age group DOB SQL range helper", () => {
  it("computes SQL DOB ranges matching getAgeGroupLabel", () => {
    const now = new Date("2027-01-15T12:00:00Z");

    const u16 = getDobBoundsForAgeGroup("U16", now);
    expect(u16).not.toBeNull();
    // Age 15 on 2027-01-15 => born between 2011-01-16 and 2012-01-15
    expect(getAgeGroupLabel(new Date("2011-06-01T00:00:00Z"), now)).toBe("U16");
    expect(new Date("2011-06-01T00:00:00Z").getTime()).toBeGreaterThanOrEqual(u16!.gte!.getTime());
    expect(new Date("2011-06-01T00:00:00Z").getTime()).toBeLessThanOrEqual(u16!.lte!.getTime());

    const senior = getDobBoundsForAgeGroup("Senior (18+)", now);
    expect(senior).not.toBeNull();
    expect(getAgeGroupLabel(new Date("2005-01-01T00:00:00Z"), now)).toBe("Senior (18+)");
    expect(new Date("2005-01-01T00:00:00Z").getTime()).toBeLessThanOrEqual(senior!.lte!.getTime());

    expect(getDobBoundsForAgeGroup("UNKNOWN", now)).toBeNull();
  });
});
