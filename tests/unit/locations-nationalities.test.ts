import { describe, expect, it } from "vitest";
import {
  formatRegion,
  getDistrictsForState,
  INDIA_STATES_AND_DISTRICTS,
  INDIAN_STATES,
  isValidIndianRegion,
  matchesRegionFilter,
  parseRegion,
} from "@/lib/india-locations";
import { isValidNationality, NATIONALITIES } from "@/lib/nationalities";

describe("Indian states, districts, and nationalities catalogs", () => {
  it("contains all 28 States and 8 Union Territories (36 total) with districts", () => {
    expect(INDIAN_STATES).toHaveLength(36);
    for (const entry of INDIA_STATES_AND_DISTRICTS) {
      expect(entry.districts.length).toBeGreaterThan(0);
    }
    expect(getDistrictsForState("Maharashtra")).toContain("Mumbai Suburban");
    expect(getDistrictsForState("Karnataka")).toContain("Bangalore Urban");
    expect(getDistrictsForState("Delhi (NCT)")).toContain("New Delhi");
    expect(getDistrictsForState("Goa")).toContain("North Goa");
  });

  it("formats, parses, validates, and filters both canonical and legacy regions", () => {
    const mumbai = formatRegion("Mumbai Suburban", "Maharashtra");
    expect(mumbai).toBe("Mumbai Suburban, Maharashtra");
    expect(isValidIndianRegion(mumbai)).toBe(true);
    expect(parseRegion(mumbai)).toEqual({
      state: "Maharashtra",
      district: "Mumbai Suburban",
    });

    expect(isValidIndianRegion("Mumbai & Maharashtra")).toBe(true);
    expect(parseRegion("Mumbai & Maharashtra")).toEqual({
      state: "Maharashtra",
      district: "Mumbai Suburban",
    });

    expect(isValidIndianRegion("Invalid Place, Nowhere")).toBe(false);
    expect(matchesRegionFilter("Pune, Maharashtra", "Maharashtra", "")).toBe(true);
    expect(matchesRegionFilter("Pune, Maharashtra", "Maharashtra", "Pune")).toBe(true);
    expect(matchesRegionFilter("Pune, Maharashtra", "Maharashtra", "Nagpur")).toBe(false);
    expect(matchesRegionFilter("Mumbai & Maharashtra", "Maharashtra", "")).toBe(true);
  });

  it("provides full world nationalities dropdown values including India and Home Nations", () => {
    expect(NATIONALITIES.length).toBeGreaterThanOrEqual(240);
    expect(isValidNationality("India")).toBe(true);
    expect(isValidNationality("England")).toBe(true);
    expect(isValidNationality("Brazil")).toBe(true);
    expect(isValidNationality("NotACountry123")).toBe(false);
  });
});
