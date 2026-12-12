import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/ground-sensors/route";
import {
  computeBaselineAndAnomaly,
  GroundSensorDetailQuerySchema,
  GroundSensorsBboxQuerySchema,
} from "@/lib/openaq";

describe("OpenAQ v3 ground-sensors proxy & baseline math", () => {
  const originalKey = process.env.OPENAQ_API_KEY;

  beforeEach(() => {
    delete process.env.OPENAQ_API_KEY;
  });

  afterEach(() => {
    if (originalKey !== undefined) {
      process.env.OPENAQ_API_KEY = originalKey;
    } else {
      delete process.env.OPENAQ_API_KEY;
    }
  });

  it("computes rolling baseline mean and anomaly percentage accurately", () => {
    const res = computeBaselineAndAnomaly(60, [40, 40, 40]);
    expect(res.baselineMean).toBe(40);
    expect(res.anomalyPct).toBe(50);

    const empty = computeBaselineAndAnomaly(60, []);
    expect(empty.baselineMean).toBeNull();
    expect(empty.anomalyPct).toBeNull();
  });

  it("validates bbox and stationId query schemas", () => {
    expect(
      GroundSensorsBboxQuerySchema.safeParse({
        minLon: 73.0,
        minLat: 19.0,
        maxLon: 73.2,
        maxLat: 19.2,
      }).success
    ).toBe(true);
    expect(
      GroundSensorsBboxQuerySchema.safeParse({
        minLon: 200,
        minLat: 19.0,
        maxLon: 73.2,
        maxLat: 19.2,
      }).success
    ).toBe(false);
    expect(GroundSensorDetailQuerySchema.safeParse({ stationId: 12345 }).success).toBe(true);
    expect(GroundSensorDetailQuerySchema.safeParse({ stationId: -5 }).success).toBe(false);
  });

  it("gracefully returns mode unconfigured when OPENAQ_API_KEY is unset", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/ground-sensors?minLon=73&minLat=19&maxLon=73.2&maxLat=19.2",
      { headers: { "x-forwarded-for": "10.0.0.99" } }
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { mode: string; stations: unknown[] };
    expect(json.mode).toBe("unconfigured");
    expect(json.stations).toEqual([]);
  });
});
