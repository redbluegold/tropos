import type { HourlyPoint, Weather } from "./schemas";

export interface BestWindowResult {
  startTime: string;
  endTime: string;
  averageUsAqi: number;
  averagePm25: number;
}

export interface PeakPollutionResult {
  time: string;
  usAqi: number;
  pm25: number;
  causeIndicator: string;
}

export interface DispersionInsight {
  status: "trapped" | "moderate" | "clearing";
  label: string;
  summary: string;
}

/**
 * Finds the 3-consecutive-hour block with the lowest average US AQI
 * within the next 24 hours of forecast data.
 */
export function findBest3HourWindow(hourly: HourlyPoint[]): BestWindowResult | null {
  const slice = hourly.slice(0, 24);
  if (slice.length < 3) return null;

  let bestIdx = 0;
  let bestAvgAqi = Infinity;
  let bestAvgPm25 = Infinity;

  for (let i = 0; i <= slice.length - 3; i++) {
    const block = [slice[i], slice[i + 1], slice[i + 2]];
    const avgAqi = block.reduce((sum, p) => sum + p.us_aqi, 0) / 3;
    const avgPm25 = block.reduce((sum, p) => sum + p.pm2_5, 0) / 3;
    if (avgAqi < bestAvgAqi) {
      bestAvgAqi = avgAqi;
      bestAvgPm25 = avgPm25;
      bestIdx = i;
    }
  }

  return {
    startTime: slice[bestIdx].time,
    endTime: slice[bestIdx + 2].time,
    averageUsAqi: Math.round(bestAvgAqi),
    averagePm25: Number(bestAvgPm25.toFixed(1)),
  };
}

/**
 * Identifies the peak pollution hour in the next 48 hours and infers its primary driver.
 */
export function findPeakPollutionHour(hourly: HourlyPoint[]): PeakPollutionResult | null {
  if (hourly.length === 0) return null;

  let peak = hourly[0];
  for (const point of hourly) {
    if (point.us_aqi > peak.us_aqi) {
      peak = point;
    }
  }

  let causeIndicator = "Elevated particulate buildup";
  if (peak.wind_speed_10m < 6 && peak.pm2_5 > 35) {
    causeIndicator = "Low-wind atmospheric trapping";
  } else if (peak.nitrogen_dioxide > 50 && peak.carbon_monoxide > 600) {
    causeIndicator = "Rush-hour traffic emissions";
  } else if (peak.ozone > 110 && peak.temperature_2m > 25) {
    causeIndicator = "Afternoon photochemical smog";
  } else if (peak.pm10 > peak.pm2_5 * 1.8 && peak.pm10 > 60) {
    causeIndicator = "Coarse road & windblown dust";
  }

  return {
    time: peak.time,
    usAqi: Math.round(peak.us_aqi),
    pm25: Number(peak.pm2_5.toFixed(1)),
    causeIndicator,
  };
}

/**
 * Correlates wind speed and relative humidity to classify atmospheric dispersion.
 */
export function computeDispersionInsight(weather: Weather): DispersionInsight {
  const wind = weather.wind_speed_10m;
  const humidity = weather.relative_humidity_2m;

  if (wind < 7) {
    return {
      status: "trapped",
      label: "Stagnant / Trapped",
      summary:
        humidity > 70
          ? `Calm winds (${wind.toFixed(1)} km/h) and high humidity (${Math.round(humidity)}%) are trapping fine particles near ground level.`
          : `Light winds (${wind.toFixed(1)} km/h) limit vertical mixing, allowing local emissions to accumulate.`,
    };
  }

  if (wind >= 15) {
    return {
      status: "clearing",
      label: "Actively Clearing",
      summary: `Brisk winds (${wind.toFixed(1)} km/h) are actively dispersing pollutants and diluting street-level concentrations.`,
    };
  }

  return {
    status: "moderate",
    label: "Moderate Dispersion",
    summary: `Steady breeze (${wind.toFixed(1)} km/h) with ${Math.round(humidity)}% humidity provides partial dilution without rapid clearing.`,
  };
}
