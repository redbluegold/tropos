import type { AqiScale, Pollutants } from "./schemas";

export type SeverityTone =
  | "good"
  | "moderate"
  | "sensitive"
  | "unhealthy"
  | "very_unhealthy"
  | "hazardous";

export interface AqiAssessment {
  value: number;
  scale: AqiScale;
  scaleLabel: string;
  category: string;
  tone: SeverityTone;
  iconKey: "check" | "info" | "alert-triangle" | "shield-alert" | "flame" | "skull";
  description: string;
  dominantPollutant: string;
}

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

function interpolateSubIndex(concentration: number, breakpoints: Breakpoint[]): number {
  const c = Math.max(0, concentration);
  for (const bp of breakpoints) {
    if (c <= bp.cHigh) {
      return Math.round(
        ((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (c - bp.cLow) + bp.iLow
      );
    }
  }
  const last = breakpoints[breakpoints.length - 1];
  const slope = (last.iHigh - last.iLow) / (last.cHigh - last.cLow);
  return Math.min(500, Math.round(last.iHigh + slope * (c - last.cHigh)));
}

// Indian CPCB National AQI Breakpoints (24h PM2.5/PM10/NO2/SO2, 8h O3/CO in mg/m3)
const CPCB_PM25: Breakpoint[] = [
  { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
  { cLow: 30, cHigh: 60, iLow: 51, iHigh: 100 },
  { cLow: 60, cHigh: 90, iLow: 101, iHigh: 200 },
  { cLow: 90, cHigh: 120, iLow: 201, iHigh: 300 },
  { cLow: 120, cHigh: 250, iLow: 301, iHigh: 400 },
  { cLow: 250, cHigh: 500, iLow: 401, iHigh: 500 },
];

const CPCB_PM10: Breakpoint[] = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 100, cHigh: 250, iLow: 101, iHigh: 200 },
  { cLow: 250, cHigh: 350, iLow: 201, iHigh: 300 },
  { cLow: 350, cHigh: 430, iLow: 301, iHigh: 400 },
  { cLow: 430, cHigh: 600, iLow: 401, iHigh: 500 },
];

const CPCB_NO2: Breakpoint[] = [
  { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
  { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
  { cLow: 80, cHigh: 180, iLow: 101, iHigh: 200 },
  { cLow: 180, cHigh: 280, iLow: 201, iHigh: 300 },
  { cLow: 280, cHigh: 400, iLow: 301, iHigh: 400 },
  { cLow: 400, cHigh: 800, iLow: 401, iHigh: 500 },
];

const CPCB_O3: Breakpoint[] = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 100, cHigh: 168, iLow: 101, iHigh: 200 },
  { cLow: 168, cHigh: 208, iLow: 201, iHigh: 300 },
  { cLow: 208, cHigh: 748, iLow: 301, iHigh: 400 },
  { cLow: 748, cHigh: 1000, iLow: 401, iHigh: 500 },
];

const CPCB_SO2: Breakpoint[] = [
  { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
  { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
  { cLow: 80, cHigh: 380, iLow: 101, iHigh: 200 },
  { cLow: 380, cHigh: 800, iLow: 201, iHigh: 300 },
  { cLow: 800, cHigh: 1600, iLow: 301, iHigh: 400 },
  { cLow: 1600, cHigh: 2600, iLow: 401, iHigh: 500 },
];

const CPCB_CO_MG: Breakpoint[] = [
  { cLow: 0, cHigh: 1, iLow: 0, iHigh: 50 },
  { cLow: 1, cHigh: 2, iLow: 51, iHigh: 100 },
  { cLow: 2, cHigh: 10, iLow: 101, iHigh: 200 },
  { cLow: 10, cHigh: 17, iLow: 201, iHigh: 300 },
  { cLow: 17, cHigh: 34, iLow: 301, iHigh: 400 },
  { cLow: 34, cHigh: 50, iLow: 401, iHigh: 500 },
];

// US EPA PM2.5 Breakpoints (2024 revision)
const EPA_PM25: Breakpoint[] = [
  { cLow: 0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 500.4, iLow: 301, iHigh: 500 },
];

export function computeIndianCpcbAqi(pollutants: Pollutants): {
  aqi: number;
  dominantPollutant: string;
} {
  const candidates: Array<{ name: string; value: number }> = [
    { name: "PM2.5", value: interpolateSubIndex(pollutants.pm2_5, CPCB_PM25) },
    { name: "PM10", value: interpolateSubIndex(pollutants.pm10, CPCB_PM10) },
    { name: "NO2", value: interpolateSubIndex(pollutants.nitrogen_dioxide, CPCB_NO2) },
    { name: "O3", value: interpolateSubIndex(pollutants.ozone, CPCB_O3) },
    { name: "SO2", value: interpolateSubIndex(pollutants.sulphur_dioxide, CPCB_SO2) },
    { name: "CO", value: interpolateSubIndex(pollutants.carbon_monoxide / 1000, CPCB_CO_MG) },
  ];

  candidates.sort((a, b) => b.value - a.value);
  return {
    aqi: candidates[0].value,
    dominantPollutant: candidates[0].name,
  };
}

export function computeUsEpaFromPm25(pm25: number): number {
  return interpolateSubIndex(pm25, EPA_PM25);
}

export function getDominantPollutant(pollutants: Pollutants): string {
  const ratios: Array<{ name: string; ratio: number }> = [
    { name: "PM2.5", ratio: pollutants.pm2_5 / 15 },
    { name: "PM10", ratio: pollutants.pm10 / 45 },
    { name: "NO2", ratio: pollutants.nitrogen_dioxide / 25 },
    { name: "O3", ratio: pollutants.ozone / 100 },
    { name: "SO2", ratio: pollutants.sulphur_dioxide / 40 },
    { name: "CO", ratio: pollutants.carbon_monoxide / 4000 },
  ];
  ratios.sort((a, b) => b.ratio - a.ratio);
  return ratios[0].name;
}

export function assessAqi(
  scale: AqiScale,
  values: { us_aqi: number; european_aqi: number; pollutants: Pollutants }
): AqiAssessment {
  const dominant = getDominantPollutant(values.pollutants);

  if (scale === "eu_eaqi") {
    const v = Math.round(values.european_aqi);
    if (v <= 20) {
      return {
        value: v,
        scale,
        scaleLabel: "European EAQI",
        category: "Good",
        tone: "good",
        iconKey: "check",
        description: "Air quality is clean; ideal for all outdoor activities.",
        dominantPollutant: dominant,
      };
    }
    if (v <= 40) {
      return {
        value: v,
        scale,
        scaleLabel: "European EAQI",
        category: "Fair",
        tone: "moderate",
        iconKey: "info",
        description: "Acceptable air quality with low risk for most people.",
        dominantPollutant: dominant,
      };
    }
    if (v <= 60) {
      return {
        value: v,
        scale,
        scaleLabel: "European EAQI",
        category: "Moderate",
        tone: "sensitive",
        iconKey: "alert-triangle",
        description: "Sensitive groups should consider reducing prolonged outdoor exertion.",
        dominantPollutant: dominant,
      };
    }
    if (v <= 80) {
      return {
        value: v,
        scale,
        scaleLabel: "European EAQI",
        category: "Poor",
        tone: "unhealthy",
        iconKey: "shield-alert",
        description: "Health effects possible for sensitive groups; limit intense outdoor exercise.",
        dominantPollutant: dominant,
      };
    }
    if (v <= 100) {
      return {
        value: v,
        scale,
        scaleLabel: "European EAQI",
        category: "Very Poor",
        tone: "very_unhealthy",
        iconKey: "flame",
        description: "Everyone may experience discomfort; move workouts indoors.",
        dominantPollutant: dominant,
      };
    }
    return {
      value: v,
      scale,
      scaleLabel: "European EAQI",
      category: "Extremely Poor",
      tone: "hazardous",
      iconKey: "skull",
      description: "Serious health alert; avoid outdoor exposure and run indoor filtration.",
      dominantPollutant: dominant,
    };
  }

  if (scale === "in_cpcb") {
    const cpcb = computeIndianCpcbAqi(values.pollutants);
    const v = cpcb.aqi;
    if (v <= 50) {
      return {
        value: v,
        scale,
        scaleLabel: "Indian CPCB AQI",
        category: "Good",
        tone: "good",
        iconKey: "check",
        description: "Minimal impact; safe for unrestricted outdoor activity.",
        dominantPollutant: cpcb.dominantPollutant,
      };
    }
    if (v <= 100) {
      return {
        value: v,
        scale,
        scaleLabel: "Indian CPCB AQI",
        category: "Satisfactory",
        tone: "moderate",
        iconKey: "info",
        description: "Minor breathing discomfort possible only for very sensitive people.",
        dominantPollutant: cpcb.dominantPollutant,
      };
    }
    if (v <= 200) {
      return {
        value: v,
        scale,
        scaleLabel: "Indian CPCB AQI",
        category: "Moderate",
        tone: "sensitive",
        iconKey: "alert-triangle",
        description: "Breathing discomfort for people with asthma, lung, or heart conditions.",
        dominantPollutant: cpcb.dominantPollutant,
      };
    }
    if (v <= 300) {
      return {
        value: v,
        scale,
        scaleLabel: "Indian CPCB AQI",
        category: "Poor",
        tone: "unhealthy",
        iconKey: "shield-alert",
        description: "Breathing discomfort on prolonged exposure for most people.",
        dominantPollutant: cpcb.dominantPollutant,
      };
    }
    if (v <= 400) {
      return {
        value: v,
        scale,
        scaleLabel: "Indian CPCB AQI",
        category: "Very Poor",
        tone: "very_unhealthy",
        iconKey: "flame",
        description: "Respiratory illness risk on prolonged exposure; wear an N95 outdoors.",
        dominantPollutant: cpcb.dominantPollutant,
      };
    }
    return {
      value: v,
      scale,
      scaleLabel: "Indian CPCB AQI",
      category: "Severe",
      tone: "hazardous",
      iconKey: "skull",
      description: "Affects healthy people and seriously impacts those with existing conditions.",
      dominantPollutant: cpcb.dominantPollutant,
    };
  }

  // Default: US EPA AQI
  const v = Math.round(values.us_aqi);
  if (v <= 50) {
    return {
      value: v,
      scale,
      scaleLabel: "US EPA AQI",
      category: "Good",
      tone: "good",
      iconKey: "check",
      description: "Air quality is satisfactory with little or no risk.",
      dominantPollutant: dominant,
    };
  }
  if (v <= 100) {
    return {
      value: v,
      scale,
      scaleLabel: "US EPA AQI",
      category: "Moderate",
      tone: "moderate",
      iconKey: "info",
      description: "Acceptable air quality; unusually sensitive individuals may feel mild effects.",
      dominantPollutant: dominant,
    };
  }
  if (v <= 150) {
    return {
      value: v,
      scale,
      scaleLabel: "US EPA AQI",
      category: "Unhealthy for Sensitive Groups",
      tone: "sensitive",
      iconKey: "alert-triangle",
      description: "Children, older adults, and people with asthma should reduce outdoor exertion.",
      dominantPollutant: dominant,
    };
  }
  if (v <= 200) {
    return {
      value: v,
      scale,
      scaleLabel: "US EPA AQI",
      category: "Unhealthy",
      tone: "unhealthy",
      iconKey: "shield-alert",
      description: "Everyone may begin to experience health effects; wear N95 outdoors.",
      dominantPollutant: dominant,
    };
  }
  if (v <= 300) {
    return {
      value: v,
      scale,
      scaleLabel: "US EPA AQI",
      category: "Very Unhealthy",
      tone: "very_unhealthy",
      iconKey: "flame",
      description: "Health alert: everyone faces elevated risk. Avoid prolonged outdoor time.",
      dominantPollutant: dominant,
    };
  }
  return {
    value: v,
    scale,
    scaleLabel: "US EPA AQI",
    category: "Hazardous",
    tone: "hazardous",
    iconKey: "skull",
    description: "Emergency conditions: stay indoors with windows sealed and HEPA filtration on.",
    dominantPollutant: dominant,
  };
}

export interface PollutantCardMeta {
  key: keyof Omit<Pollutants, "dust">;
  label: string;
  unit: string;
  whoGuideline: number;
  whoLabel: string;
  plainMeaning: string;
}

export const POLLUTANT_META: PollutantCardMeta[] = [
  {
    key: "pm2_5",
    label: "PM2.5",
    unit: "µg/m³",
    whoGuideline: 15,
    whoLabel: "WHO 24h: 15 µg/m³",
    plainMeaning: "Microscopic soot & smoke particles that penetrate deep into lungs and bloodstream.",
  },
  {
    key: "pm10",
    label: "PM10",
    unit: "µg/m³",
    whoGuideline: 45,
    whoLabel: "WHO 24h: 45 µg/m³",
    plainMeaning: "Coarse road dust, pollen, and construction particles that irritate airways.",
  },
  {
    key: "nitrogen_dioxide",
    label: "NO₂",
    unit: "µg/m³",
    whoGuideline: 25,
    whoLabel: "WHO 24h: 25 µg/m³",
    plainMeaning: "Traffic and combustion gas that inflames bronchial airways and worsens asthma.",
  },
  {
    key: "ozone",
    label: "O₃",
    unit: "µg/m³",
    whoGuideline: 100,
    whoLabel: "WHO 8h: 100 µg/m³",
    plainMeaning: "Sunlight-driven smog gas that triggers chest tightness and shortness of breath.",
  },
  {
    key: "sulphur_dioxide",
    label: "SO₂",
    unit: "µg/m³",
    whoGuideline: 40,
    whoLabel: "WHO 24h: 40 µg/m³",
    plainMeaning: "Industrial & fuel-burning gas that causes rapid airway constriction.",
  },
  {
    key: "carbon_monoxide",
    label: "CO",
    unit: "µg/m³",
    whoGuideline: 4000,
    whoLabel: "WHO 24h: 4,000 µg/m³",
    plainMeaning: "Incomplete-exhaust gas that reduces oxygen delivery to your heart and brain.",
  },
];
