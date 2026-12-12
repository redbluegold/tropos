import { describe, expect, it } from "vitest";
import { computeComparisonDelta, evaluateAqiAlert } from "@/lib/compare";
import type { HourlyPoint } from "@/lib/schemas";

function makePoint(usAqi: number, pm25: number, wind = 8): HourlyPoint {
  return {
    time: "2026-12-12T00:00:00.000Z",
    us_aqi: usAqi,
    european_aqi: Math.round(usAqi * 0.55),
    pm2_5: pm25,
    pm10: pm25 * 1.6,
    nitrogen_dioxide: 45,
    ozone: 60,
    sulphur_dioxide: 15,
    carbon_monoxide: 500,
    dust: 10,
    temperature_2m: 22,
    relative_humidity_2m: 60,
    wind_speed_10m: wind,
    wind_direction_10m: 240,
  };
}

describe("Air Duel comparison & personal AQI alert threshold", () => {
  it("computes AQI, PM2.5, and annual cigarette equivalence delta", () => {
    const locA = makePoint(165, 76);
    const locB = makePoint(36, 10);

    const delta = computeComparisonDelta(locA, locB, "us_epa");
    expect(delta.aqiDiff).toBe(129);
    expect(delta.pm25Diff).toBe(66);
    // (76 - 10) / 22 * 365 = 3 * 365 = 1095
    expect(delta.annualCigarettesDelta).toBe(1095);
  });

  it("evaluates AQI alert threshold triggers and exceedance", () => {
    const triggered = evaluateAqiAlert(182, 150);
    expect(triggered.triggered).toBe(true);
    expect(triggered.exceedance).toBe(32);

    const safe = evaluateAqiAlert(85, 150);
    expect(safe.triggered).toBe(false);
    expect(safe.exceedance).toBe(0);
  });
});
