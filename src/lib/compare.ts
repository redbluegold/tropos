import { assessAqi } from "./aqi";
import type { AqiScale, HourlyPoint } from "./schemas";

export interface ComparisonDelta {
  aqiA: number;
  aqiB: number;
  aqiDiff: number;
  pm25A: number;
  pm25B: number;
  pm25Diff: number;
  no2A: number;
  no2B: number;
  o3A: number;
  o3B: number;
  windA: number;
  windB: number;
  annualCigarettesDelta: number;
}

export function computeComparisonDelta(
  currentA: HourlyPoint,
  currentB: HourlyPoint,
  scale: AqiScale
): ComparisonDelta {
  const assessA = assessAqi(scale, {
    us_aqi: currentA.us_aqi,
    european_aqi: currentA.european_aqi,
    pollutants: currentA,
  });
  const assessB = assessAqi(scale, {
    us_aqi: currentB.us_aqi,
    european_aqi: currentB.european_aqi,
    pollutants: currentB,
  });

  const pm25A = Number(currentA.pm2_5.toFixed(1));
  const pm25B = Number(currentB.pm2_5.toFixed(1));
  const pm25Diff = Number((pm25A - pm25B).toFixed(1));

  // Berkeley Earth benchmark: ~22 ug/m3 PM2.5 = 1 cig/day -> * 365 days/yr
  const annualCigarettesDelta = Math.round(((pm25A - pm25B) / 22) * 365);

  return {
    aqiA: assessA.value,
    aqiB: assessB.value,
    aqiDiff: assessA.value - assessB.value,
    pm25A,
    pm25B,
    pm25Diff,
    no2A: Number(currentA.nitrogen_dioxide.toFixed(1)),
    no2B: Number(currentB.nitrogen_dioxide.toFixed(1)),
    o3A: Number(currentA.ozone.toFixed(1)),
    o3B: Number(currentB.ozone.toFixed(1)),
    windA: Number(currentA.wind_speed_10m.toFixed(1)),
    windB: Number(currentB.wind_speed_10m.toFixed(1)),
    annualCigarettesDelta,
  };
}

export interface AlertStatus {
  triggered: boolean;
  exceedance: number;
  guidance: string;
}

export function evaluateAqiAlert(currentAqi: number, threshold: number): AlertStatus {
  const clampedThreshold = Math.max(25, Math.min(400, threshold));
  const exceedance = Math.round(currentAqi - clampedThreshold);
  if (exceedance > 0) {
    return {
      triggered: true,
      exceedance,
      guidance:
        currentAqi >= 200
          ? "Hazardous spike: stay indoors with HEPA filtration and wear a fitted N95/KN95 if going out."
          : "Exceeds your personal threshold: postpone vigorous outdoor exercise or wear an N95 mask.",
    };
  }
  return {
    triggered: false,
    exceedance: 0,
    guidance: "Within your configured air quality threshold.",
  };
}
