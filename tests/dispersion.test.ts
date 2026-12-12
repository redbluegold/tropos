import { describe, expect, it } from "vitest";
import {
  computeDispersionInsight,
  findBest3HourWindow,
  findPeakPollutionHour,
} from "@/lib/dispersion";
import type { HourlyPoint } from "@/lib/schemas";

function makePoint(hourOffset: number, usAqi: number, pm25: number, wind = 8): HourlyPoint {
  const t = new Date(Date.UTC(2026, 11, 12, hourOffset, 0, 0)).toISOString();
  return {
    time: t,
    us_aqi: usAqi,
    european_aqi: Math.round(usAqi * 0.55),
    pm2_5: pm25,
    pm10: pm25 * 1.5,
    nitrogen_dioxide: 30,
    ozone: 50,
    sulphur_dioxide: 8,
    carbon_monoxide: 400,
    dust: 5,
    temperature_2m: 22,
    relative_humidity_2m: 60,
    wind_speed_10m: wind,
    wind_direction_10m: 180,
  };
}

describe("48-hour forecast & dispersion intelligence", () => {
  it("finds the lowest average 3-hour window in the next 24 hours", () => {
    const hourly: HourlyPoint[] = Array.from({ length: 24 }, (_, idx) => {
      if (idx >= 10 && idx <= 12) return makePoint(idx, 24, 6);
      return makePoint(idx, 120, 44);
    });

    const best = findBest3HourWindow(hourly);
    expect(best).not.toBeNull();
    expect(best?.averageUsAqi).toBe(24);
    expect(best?.averagePm25).toBe(6);
    expect(best?.startTime).toBe(hourly[10].time);
    expect(best?.endTime).toBe(hourly[12].time);
  });

  it("identifies the peak pollution hour and cause indicator", () => {
    const hourly: HourlyPoint[] = [
      makePoint(0, 60, 18, 12),
      makePoint(1, 210, 140, 3.2),
      makePoint(2, 90, 30, 10),
    ];

    const peak = findPeakPollutionHour(hourly);
    expect(peak).not.toBeNull();
    expect(peak?.usAqi).toBe(210);
    expect(peak?.causeIndicator).toBe("Low-wind atmospheric trapping");
  });

  it("classifies trapped vs clearing dispersion from wind and humidity", () => {
    const trapped = computeDispersionInsight({
      temperature_2m: 18,
      relative_humidity_2m: 82,
      wind_speed_10m: 3.5,
      wind_direction_10m: 270,
    });
    expect(trapped.status).toBe("trapped");

    const clearing = computeDispersionInsight({
      temperature_2m: 20,
      relative_humidity_2m: 45,
      wind_speed_10m: 20,
      wind_direction_10m: 220,
    });
    expect(clearing.status).toBe("clearing");
  });
});
