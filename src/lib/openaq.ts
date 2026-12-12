import { z } from "zod";

export const GroundSensorsBboxQuerySchema = z.object({
  minLon: z.coerce.number().min(-180).max(180),
  minLat: z.coerce.number().min(-90).max(90),
  maxLon: z.coerce.number().min(-180).max(180),
  maxLat: z.coerce.number().min(-90).max(90),
});

export const GroundSensorDetailQuerySchema = z.object({
  stationId: z.coerce.number().int().positive(),
});

export interface GroundStationSummary {
  id: number;
  name: string;
  locality: string;
  country: string;
  latitude: number;
  longitude: number;
  isMonitor: boolean;
  provider: string;
  parameters: string[];
  lastUpdated: string | null;
}

export interface GroundReading {
  parameter: string;
  value: number;
  units: string;
  datetime: string | null;
}

export interface GroundStationDetail {
  id: number;
  name: string;
  locality: string;
  country: string;
  latitude: number;
  longitude: number;
  provider: string;
  readings: GroundReading[];
  pm25BaselineMean: number | null;
  pm25AnomalyPct: number | null;
  baselineDaysCount: number;
}

export function computeBaselineAndAnomaly(
  currentPm25: number | null,
  dailyValues: number[]
): { baselineMean: number | null; anomalyPct: number | null } {
  const valid = dailyValues.filter((v) => Number.isFinite(v) && v >= 0);
  if (valid.length === 0) {
    return { baselineMean: null, anomalyPct: null };
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  const baselineMean = Number((sum / valid.length).toFixed(1));
  if (currentPm25 === null || !Number.isFinite(currentPm25) || baselineMean <= 0) {
    return { baselineMean, anomalyPct: null };
  }
  const anomalyPct = Math.round(((currentPm25 - baselineMean) / baselineMean) * 100);
  return { baselineMean, anomalyPct };
}
