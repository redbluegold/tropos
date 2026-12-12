import { describe, expect, it } from "vitest";
import {
  classifyOverpassElements,
  getDeterministicLocationContext,
} from "@/lib/locationContext";
import { LocationContextQuerySchema } from "@/lib/schemas";

describe("Hyperlocal location context & Overpass classifier", () => {
  it("detects Taloja MIDC industrial corridor from coordinates", () => {
    const ctx = getDeterministicLocationContext(19.0715, 73.119);
    expect(ctx.regionId).toBe("taloja_midc");
    expect(ctx.corridorLabel).toContain("MIDC Taloja");
    expect(ctx.landUseTags).toContain("industrial");
    expect(ctx.isIndianIndustrialOrUrban).toBe(true);
    expect(ctx.nearbyFeatures.length).toBeGreaterThanOrEqual(2);
  });

  it("classifies Overpass OSM industrial, quarry, and highway tags", () => {
    const classified = classifyOverpassElements([
      { tags: { landuse: "industrial", name: "Taloja MIDC Phase II" } },
      { tags: { landuse: "quarry", name: "Kharghar Stone Quarry" } },
      { tags: { highway: "trunk", name: "NH-48" } },
    ]);

    expect(classified.landUseTags).toEqual(
      expect.arrayContaining(["industrial", "quarry", "highway"])
    );
    expect(classified.nearbyFeatures).toHaveLength(3);
  });

  it("validates coordinates strictly via LocationContextQuerySchema", () => {
    expect(LocationContextQuerySchema.safeParse({ lat: 19.07, lon: 73.12 }).success).toBe(true);
    expect(LocationContextQuerySchema.safeParse({ lat: 95, lon: 73.12 }).success).toBe(false);
    expect(LocationContextQuerySchema.safeParse({ lat: 19.07, lon: 200 }).success).toBe(false);
  });
});
