import { describe, expect, it } from "vitest";
import { assessAqi, computeIndianCpcbAqi, computeUsEpaFromPm25 } from "@/lib/aqi";
import type { Pollutants } from "@/lib/schemas";

const CLEAN_POLLUTANTS: Pollutants = {
  pm2_5: 6,
  pm10: 12,
  nitrogen_dioxide: 15,
  ozone: 40,
  sulphur_dioxide: 5,
  carbon_monoxide: 200,
  dust: 2,
};

const SEVERE_POLLUTANTS: Pollutants = {
  pm2_5: 270,
  pm10: 410,
  nitrogen_dioxide: 95,
  ozone: 70,
  sulphur_dioxide: 35,
  carbon_monoxide: 2400,
  dust: 80,
};

describe("AQI calculations & scale boundaries", () => {
  it("computes US EPA PM2.5 breakpoints accurately", () => {
    expect(computeUsEpaFromPm25(0)).toBe(0);
    expect(computeUsEpaFromPm25(9.0)).toBe(50);
    expect(computeUsEpaFromPm25(35.4)).toBe(100);
    expect(computeUsEpaFromPm25(150)).toBeGreaterThan(200);
  });

  it("computes Indian CPCB National AQI via linear interpolation", () => {
    const clean = computeIndianCpcbAqi(CLEAN_POLLUTANTS);
    expect(clean.aqi).toBeLessThanOrEqual(50);

    const severe = computeIndianCpcbAqi(SEVERE_POLLUTANTS);
    expect(severe.aqi).toBeGreaterThan(400);
    expect(severe.dominantPollutant).toBe("PM2.5");
  });

  it("returns category, tone, and iconKey across US EPA, EU EAQI, and India CPCB", () => {
    const usGood = assessAqi("us_epa", {
      us_aqi: 35,
      european_aqi: 20,
      pollutants: CLEAN_POLLUTANTS,
    });
    expect(usGood.category).toBe("Good");
    expect(usGood.iconKey).toBe("check");

    const euPoor = assessAqi("eu_eaqi", {
      us_aqi: 160,
      european_aqi: 75,
      pollutants: SEVERE_POLLUTANTS,
    });
    expect(euPoor.category).toBe("Poor");
    expect(euPoor.iconKey).toBe("shield-alert");

    const inSevere = assessAqi("in_cpcb", {
      us_aqi: 340,
      european_aqi: 150,
      pollutants: SEVERE_POLLUTANTS,
    });
    expect(inSevere.category).toBe("Severe");
    expect(inSevere.iconKey).toBe("skull");
  });
});
