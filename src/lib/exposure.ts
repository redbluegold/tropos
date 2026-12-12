import { computeUsEpaFromPm25 } from "./aqi";
import type { ActivityType, MaskType } from "./schemas";

// Minute ventilation rate in m^3 / minute (EPA Exposure Factors Handbook averages)
export const ACTIVITY_VENTILATION_M3_PER_MIN: Record<
  ActivityType,
  { label: string; rateM3PerMin: number; indoorFactor: number }
> = {
  walking: { label: "Walking", rateM3PerMin: 0.015, indoorFactor: 1.0 },
  running_cycling: { label: "Running / Cycling", rateM3PerMin: 0.042, indoorFactor: 1.0 },
  kids_play: { label: "Kids Outdoor Play", rateM3PerMin: 0.022, indoorFactor: 1.0 },
  commuting: { label: "Commuting", rateM3PerMin: 0.012, indoorFactor: 0.85 },
  indoor_windows_open: { label: "Indoor w/ Windows Open", rateM3PerMin: 0.008, indoorFactor: 0.65 },
};

// Filtration penetration factor (1 - filtration efficiency)
export const MASK_FILTRATION_FACTOR: Record<
  MaskType,
  { label: string; penetration: number }
> = {
  none: { label: "No Mask", penetration: 1.0 },
  surgical: { label: "Surgical Mask", penetration: 0.65 },
  n95_kn95: { label: "N95 / KN95", penetration: 0.12 },
  indoor_hepa: { label: "Indoor HEPA", penetration: 0.15 },
};

export interface ExposureDoseResult {
  nowDoseUg: number;
  bestWindowDoseUg: number;
  timingReductionPct: number;
  n95NowDoseUg: number;
  maskReductionPct: number;
  combinedBestAndN95DoseUg: number;
  combinedReductionPct: number;
}

export function calculateInhaledPm25DoseUg(params: {
  pm25UgM3: number;
  activity: ActivityType;
  durationMinutes: number;
  maskType: MaskType;
}): number {
  const act = ACTIVITY_VENTILATION_M3_PER_MIN[params.activity];
  const mask = MASK_FILTRATION_FACTOR[params.maskType];
  const effectivePm25 = Math.max(0, params.pm25UgM3) * act.indoorFactor;
  const dose = act.rateM3PerMin * effectivePm25 * params.durationMinutes * mask.penetration;
  return Number(dose.toFixed(2));
}

export function compareExposureScenarios(params: {
  currentPm25: number;
  bestWindowPm25: number;
  activity: ActivityType;
  durationMinutes: number;
  maskType: MaskType;
}): ExposureDoseResult {
  const nowDoseUg = calculateInhaledPm25DoseUg({
    pm25UgM3: params.currentPm25,
    activity: params.activity,
    durationMinutes: params.durationMinutes,
    maskType: params.maskType,
  });

  const bestWindowDoseUg = calculateInhaledPm25DoseUg({
    pm25UgM3: params.bestWindowPm25,
    activity: params.activity,
    durationMinutes: params.durationMinutes,
    maskType: params.maskType,
  });

  const n95NowDoseUg = calculateInhaledPm25DoseUg({
    pm25UgM3: params.currentPm25,
    activity: params.activity,
    durationMinutes: params.durationMinutes,
    maskType: "n95_kn95",
  });

  const combinedBestAndN95DoseUg = calculateInhaledPm25DoseUg({
    pm25UgM3: params.bestWindowPm25,
    activity: params.activity,
    durationMinutes: params.durationMinutes,
    maskType: "n95_kn95",
  });

  const pct = (base: number, next: number): number => {
    if (base <= 0) return 0;
    return Math.max(0, Math.round(((base - next) / base) * 100));
  };

  return {
    nowDoseUg,
    bestWindowDoseUg,
    timingReductionPct: pct(nowDoseUg, bestWindowDoseUg),
    n95NowDoseUg,
    maskReductionPct: pct(nowDoseUg, n95NowDoseUg),
    combinedBestAndN95DoseUg,
    combinedReductionPct: pct(nowDoseUg, combinedBestAndN95DoseUg),
  };
}

export interface WhatIfParams {
  baselinePm25: number;
  trafficReductionPct: number; // 0..60
  windBoostKmh: number; // 0..25
  activity: ActivityType;
  durationMinutes: number;
  baselineMask: MaskType;
  simulatedMask: MaskType;
}

export interface WhatIfResult {
  baselinePm25: number;
  projectedPm25: number;
  baselineUsAqi: number;
  projectedUsAqi: number;
  baselineDoseUg: number;
  projectedDoseUg: number;
  doseReductionPct: number;
  dailyCo2AvoidedKg: number;
}

export function simulateWhatIfScenario(params: WhatIfParams): WhatIfResult {
  const clampedTrafficPct = Math.min(60, Math.max(0, params.trafficReductionPct));
  // Traffic accounts for ~45% of urban PM2.5; wind boost dilutes up to ~35%
  const trafficFactor = 1 - (clampedTrafficPct / 100) * 0.45;
  const windFactor = 1 - Math.min(0.35, Math.max(0, params.windBoostKmh) * 0.014);
  const projectedPm25 = Number(
    Math.max(1, params.baselinePm25 * trafficFactor * windFactor).toFixed(1)
  );

  const baselineDoseUg = calculateInhaledPm25DoseUg({
    pm25UgM3: params.baselinePm25,
    activity: params.activity,
    durationMinutes: params.durationMinutes,
    maskType: params.baselineMask,
  });

  const projectedDoseUg = calculateInhaledPm25DoseUg({
    pm25UgM3: projectedPm25,
    activity: params.activity,
    durationMinutes: params.durationMinutes,
    maskType: params.simulatedMask,
  });

  const doseReductionPct =
    baselineDoseUg > 0
      ? Math.max(0, Math.round(((baselineDoseUg - projectedDoseUg) / baselineDoseUg) * 100))
      : 0;

  // 1,000 commuters * 20 km/day avg round-trip * 0.192 kg CO2/km petrol car = 3,840 kg CO2/day baseline
  const dailyCo2AvoidedKg = Math.round(3840 * (clampedTrafficPct / 100));

  return {
    baselinePm25: Number(params.baselinePm25.toFixed(1)),
    projectedPm25,
    baselineUsAqi: computeUsEpaFromPm25(params.baselinePm25),
    projectedUsAqi: computeUsEpaFromPm25(projectedPm25),
    baselineDoseUg,
    projectedDoseUg,
    doseReductionPct,
    dailyCo2AvoidedKg,
  };
}
