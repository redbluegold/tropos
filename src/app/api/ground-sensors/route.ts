import { NextRequest, NextResponse } from "next/server";
import {
  computeBaselineAndAnomaly,
  GroundSensorDetailQuerySchema,
  GroundSensorsBboxQuerySchema,
  type GroundReading,
  type GroundStationDetail,
  type GroundStationSummary,
} from "@/lib/openaq";
import { getClientIp } from "@/lib/rateLimit";
import { groundSensorsCache, groundSensorsLimiter } from "@/lib/serverState";

export const dynamic = "force-dynamic";

const OPENAQ_BASE = "https://api.openaq.org/v3";

async function fetchOpenAQ<T>(path: string, apiKey: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${OPENAQ_BASE}${path}`, {
      headers: { "X-API-Key": apiKey, Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`OpenAQ HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface RawLocationItem {
  id: number;
  name?: string | null;
  locality?: string | null;
  country?: { name?: string | null; code?: string | null } | null;
  coordinates?: { latitude?: number; longitude?: number } | null;
  isMonitor?: boolean;
  provider?: { name?: string | null } | null;
  sensors?: Array<{
    id: number;
    parameter?: { id?: number; name?: string; units?: string; displayName?: string };
  }>;
  datetimeLast?: { utc?: string | null } | null;
}

interface RawLocationsResp {
  results?: RawLocationItem[];
}

interface RawLatestResp {
  results?: Array<{
    sensorsId?: number;
    value?: number;
    datetime?: { utc?: string | null } | null;
  }>;
}

interface RawSensorDaysResp {
  results?: Array<{
    value?: number;
    summary?: { avg?: number; mean?: number } | null;
  }>;
}

function normalizeStations(items: RawLocationItem[]): GroundStationSummary[] {
  const stations: GroundStationSummary[] = [];
  for (const item of items) {
    const lat = item.coordinates?.latitude;
    const lon = item.coordinates?.longitude;
    if (typeof lat !== "number" || typeof lon !== "number") continue;

    const params = Array.from(
      new Set(
        (item.sensors ?? [])
          .map((s) => s.parameter?.displayName || s.parameter?.name || "")
          .filter(Boolean)
      )
    );

    stations.push({
      id: item.id,
      name: item.name?.trim() || `Station #${item.id}`,
      locality: item.locality?.trim() || "",
      country: item.country?.name?.trim() || item.country?.code?.trim() || "",
      latitude: lat,
      longitude: lon,
      isMonitor: Boolean(item.isMonitor),
      provider: item.provider?.name?.trim() || "OpenAQ Network",
      parameters: params,
      lastUpdated: item.datetimeLast?.utc ?? null,
    });
  }
  return stations;
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rate = groundSensorsLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const stationIdParam = request.nextUrl.searchParams.get("stationId");
  const apiKey = process.env.OPENAQ_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      stationIdParam
        ? { mode: "unconfigured", detail: null }
        : { mode: "unconfigured", stations: [] },
      { status: 200 }
    );
  }

  // Branch 1: Station Detail (?stationId=<id>)
  if (stationIdParam !== null) {
    const parsedId = GroundSensorDetailQuerySchema.safeParse({ stationId: stationIdParam });
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid stationId parameter." }, { status: 400 });
    }
    const stationId = parsedId.data.stationId;
    const cacheKey = `station:${stationId}`;
    const fresh = groundSensorsCache.getFresh(cacheKey);
    if (fresh) {
      return NextResponse.json(fresh, { status: 200 });
    }

    try {
      const [locResp, latestResp] = await Promise.all([
        fetchOpenAQ<{ results?: RawLocationItem[] }>(`/locations/${stationId}`, apiKey),
        fetchOpenAQ<RawLatestResp>(`/locations/${stationId}/latest`, apiKey),
      ]);

      const loc = locResp.results?.[0];
      if (!loc) {
        return NextResponse.json({ mode: "unavailable", detail: null }, { status: 200 });
      }

      const sensorMap = new Map<number, { name: string; units: string }>();
      let pm25SensorId: number | null = null;
      for (const s of loc.sensors ?? []) {
        const pName = (s.parameter?.name || "").toLowerCase();
        const label = s.parameter?.displayName || s.parameter?.name || "Unknown";
        const units = s.parameter?.units || "µg/m³";
        sensorMap.set(s.id, { name: label, units });
        if (s.parameter?.id === 2 || pName === "pm25" || pName === "pm2.5") {
          pm25SensorId = s.id;
        }
      }

      const readings: GroundReading[] = [];
      let currentPm25: number | null = null;

      for (const item of latestResp.results ?? []) {
        if (typeof item.sensorsId !== "number" || typeof item.value !== "number") continue;
        const meta = sensorMap.get(item.sensorsId);
        if (!meta) continue;
        readings.push({
          parameter: meta.name,
          value: Number(item.value.toFixed(1)),
          units: meta.units,
          datetime: item.datetime?.utc ?? null,
        });
        if (item.sensorsId === pm25SensorId) {
          currentPm25 = item.value;
        }
      }

      // Fetch 30-day rolling baseline for PM2.5 sensor
      let dailyValues: number[] = [];
      if (pm25SensorId !== null) {
        try {
          const daysResp = await fetchOpenAQ<RawSensorDaysResp>(
            `/sensors/${pm25SensorId}/days?limit=30`,
            apiKey
          );
          dailyValues = (daysResp.results ?? [])
            .map((d) => d.summary?.avg ?? d.summary?.mean ?? d.value)
            .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
        } catch {
          try {
            const yearlyResp = await fetchOpenAQ<RawSensorDaysResp>(
              `/sensors/${pm25SensorId}/days/yearly`,
              apiKey
            );
            dailyValues = (yearlyResp.results ?? [])
              .map((d) => d.summary?.avg ?? d.summary?.mean ?? d.value)
              .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
          } catch {
            dailyValues = [];
          }
        }
      }

      const { baselineMean, anomalyPct } = computeBaselineAndAnomaly(currentPm25, dailyValues);

      const detail: GroundStationDetail = {
        id: loc.id,
        name: loc.name?.trim() || `Station #${loc.id}`,
        locality: loc.locality?.trim() || "",
        country: loc.country?.name?.trim() || loc.country?.code?.trim() || "",
        latitude: loc.coordinates?.latitude ?? 0,
        longitude: loc.coordinates?.longitude ?? 0,
        provider: loc.provider?.name?.trim() || "OpenAQ Network",
        readings,
        pm25BaselineMean: baselineMean,
        pm25AnomalyPct: anomalyPct,
        baselineDaysCount: dailyValues.length,
      };

      const payload = { mode: "live", detail };
      groundSensorsCache.set(cacheKey, payload);
      return NextResponse.json(payload, { status: 200 });
    } catch {
      const stale = groundSensorsCache.getStale(cacheKey);
      if (stale) {
        return NextResponse.json(stale, { status: 200 });
      }
      return NextResponse.json({ mode: "unavailable", detail: null }, { status: 200 });
    }
  }

  // Branch 2: Viewport Bounding-Box Query (?minLon=...&minLat=...&maxLon=...&maxLat=...)
  const parsedBbox = GroundSensorsBboxQuerySchema.safeParse({
    minLon: request.nextUrl.searchParams.get("minLon"),
    minLat: request.nextUrl.searchParams.get("minLat"),
    maxLon: request.nextUrl.searchParams.get("maxLon"),
    maxLat: request.nextUrl.searchParams.get("maxLat"),
  });

  if (!parsedBbox.success) {
    return NextResponse.json(
      { error: "Invalid bounding box parameters (minLon, minLat, maxLon, maxLat)." },
      { status: 400 }
    );
  }

  const { minLon, minLat, maxLon, maxLat } = parsedBbox.data;
  const cacheKey = `bbox:${minLon.toFixed(2)},${minLat.toFixed(2)},${maxLon.toFixed(2)},${maxLat.toFixed(2)}`;
  const fresh = groundSensorsCache.getFresh(cacheKey);
  if (fresh) {
    return NextResponse.json(fresh, { status: 200 });
  }

  try {
    let resp = await fetchOpenAQ<RawLocationsResp>(
      `/locations?bbox=${minLon},${minLat},${maxLon},${maxLat}&parameters_id=2&limit=50`,
      apiKey
    );

    if (!resp.results || resp.results.length === 0) {
      resp = await fetchOpenAQ<RawLocationsResp>(
        `/locations?bbox=${minLon},${minLat},${maxLon},${maxLat}&limit=40`,
        apiKey
      );
    }

    const stations = normalizeStations(resp.results ?? []);
    const payload = { mode: "live", stations };
    groundSensorsCache.set(cacheKey, payload);
    return NextResponse.json(payload, { status: 200 });
  } catch {
    const stale = groundSensorsCache.getStale(cacheKey);
    if (stale) {
      return NextResponse.json(stale, { status: 200 });
    }
    return NextResponse.json({ mode: "unavailable", stations: [] }, { status: 200 });
  }
}
