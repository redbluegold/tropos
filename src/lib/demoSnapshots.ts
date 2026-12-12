import type { AirQualityBundle, HourlyPoint, PresetKey } from "./schemas";

export interface DemoPresetMeta {
  key: PresetKey;
  label: string;
  shortLabel: string;
  latitude: number;
  longitude: number;
  timezone: string;
  badgeHint: string;
}

export const DEMO_PRESETS: DemoPresetMeta[] = [
  {
    key: "taloja_midc",
    label: "Taloja MIDC, Navi Mumbai",
    shortLabel: "Taloja MIDC",
    latitude: 19.0715,
    longitude: 73.119,
    timezone: "Asia/Kolkata",
    badgeHint: "Industrial Belt",
  },
  {
    key: "new_delhi",
    label: "New Delhi, India",
    shortLabel: "New Delhi",
    latitude: 28.6139,
    longitude: 77.209,
    timezone: "Asia/Kolkata",
    badgeHint: "High PM2.5",
  },
  {
    key: "london",
    label: "London, UK",
    shortLabel: "London",
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: "Europe/London",
    badgeHint: "Low / Mild",
  },
  {
    key: "tokyo",
    label: "Tokyo, Japan",
    shortLabel: "Tokyo",
    latitude: 35.6762,
    longitude: 139.6503,
    timezone: "Asia/Tokyo",
    badgeHint: "Clean",
  },
  {
    key: "los_angeles",
    label: "Los Angeles, USA",
    shortLabel: "Los Angeles",
    latitude: 34.0522,
    longitude: -118.2437,
    timezone: "America/Los_Angeles",
    badgeHint: "Ozone / Moderate",
  },
  {
    key: "severe_spike",
    label: "Simulated Severe Spike (AQI 340+)",
    shortLabel: "Severe Spike",
    latitude: 28.6139,
    longitude: 77.209,
    timezone: "Asia/Kolkata",
    badgeHint: "Hazardous Demo",
  },
];

// Deterministic anchor timestamp prevents SSR/client hydration mismatches
const DEFAULT_ANCHOR_ISO = "2026-12-12T00:00:00.000Z";

function build48hSeries(base: Omit<HourlyPoint, "time">, diurnalAmp: number): HourlyPoint[] {
  const now = new Date(DEFAULT_ANCHOR_ISO);
  now.setUTCMinutes(0, 0, 0);
  const points: HourlyPoint[] = [];

  for (let i = 0; i < 48; i++) {
    const t = new Date(now.getTime() + i * 3600_000);
    const hour = t.getUTCHours();
    const wave =
      Math.sin(((hour - 6) / 24) * Math.PI * 2) * diurnalAmp +
      Math.cos(((hour - 19) / 12) * Math.PI * 2) * (diurnalAmp * 0.45);
    const scale = Math.max(0.65, 1 + wave);

    const pm2_5 = Number(Math.max(2, base.pm2_5 * scale).toFixed(1));
    const pm10 = Number(Math.max(4, base.pm10 * scale).toFixed(1));
    const us_aqi = Math.min(480, Math.max(10, Math.round(base.us_aqi * scale)));
    const european_aqi = Math.min(250, Math.max(8, Math.round(base.european_aqi * scale)));
    const wind = Number(
      Math.max(1.5, base.wind_speed_10m + Math.sin((hour / 24) * Math.PI * 2) * 3.5).toFixed(1)
    );

    points.push({
      time: t.toISOString(),
      us_aqi,
      european_aqi,
      pm2_5,
      pm10,
      nitrogen_dioxide: Number(Math.max(4, base.nitrogen_dioxide * scale).toFixed(1)),
      ozone: Number(
        Math.max(12, base.ozone * (1 + Math.sin(((hour - 10) / 24) * Math.PI * 2) * 0.3)).toFixed(1)
      ),
      sulphur_dioxide: Number(Math.max(1, base.sulphur_dioxide * scale).toFixed(1)),
      carbon_monoxide: Math.round(Math.max(150, base.carbon_monoxide * scale)),
      dust: Number(Math.max(0, base.dust * scale).toFixed(1)),
      temperature_2m: Number(
        (base.temperature_2m + Math.sin(((hour - 9) / 24) * Math.PI * 2) * 4.2).toFixed(1)
      ),
      relative_humidity_2m: Math.min(
        96,
        Math.max(20, Math.round(base.relative_humidity_2m - Math.sin(((hour - 9) / 24) * Math.PI * 2) * 10))
      ),
      wind_speed_10m: wind,
      wind_direction_10m: base.wind_direction_10m,
    });
  }

  return points;
}

const SNAPSHOT_BASES: Record<PresetKey, { meta: DemoPresetMeta; base: Omit<HourlyPoint, "time">; amp: number }> = {
  taloja_midc: {
    meta: DEMO_PRESETS[0],
    amp: 0.22,
    base: {
      us_aqi: 162,
      european_aqi: 88,
      pm2_5: 76.4,
      pm10: 142.0,
      nitrogen_dioxide: 58.2,
      ozone: 61.0,
      sulphur_dioxide: 31.4,
      carbon_monoxide: 980,
      dust: 38.0,
      temperature_2m: 28.4,
      relative_humidity_2m: 58,
      wind_speed_10m: 6.2,
      wind_direction_10m: 285,
    },
  },
  new_delhi: {
    meta: DEMO_PRESETS[1],
    amp: 0.24,
    base: {
      us_aqi: 184,
      european_aqi: 96,
      pm2_5: 108.5,
      pm10: 176.0,
      nitrogen_dioxide: 62.4,
      ozone: 54.0,
      sulphur_dioxide: 19.2,
      carbon_monoxide: 1240,
      dust: 48.0,
      temperature_2m: 23.0,
      relative_humidity_2m: 64,
      wind_speed_10m: 4.8,
      wind_direction_10m: 295,
    },
  },
  london: {
    meta: DEMO_PRESETS[2],
    amp: 0.16,
    base: {
      us_aqi: 36,
      european_aqi: 22,
      pm2_5: 7.4,
      pm10: 14.2,
      nitrogen_dioxide: 21.8,
      ozone: 48.5,
      sulphur_dioxide: 4.1,
      carbon_monoxide: 280,
      dust: 3.0,
      temperature_2m: 12.5,
      relative_humidity_2m: 74,
      wind_speed_10m: 16.4,
      wind_direction_10m: 240,
    },
  },
  tokyo: {
    meta: DEMO_PRESETS[3],
    amp: 0.14,
    base: {
      us_aqi: 29,
      european_aqi: 18,
      pm2_5: 5.8,
      pm10: 12.0,
      nitrogen_dioxide: 18.2,
      ozone: 52.0,
      sulphur_dioxide: 3.5,
      carbon_monoxide: 240,
      dust: 2.5,
      temperature_2m: 16.0,
      relative_humidity_2m: 58,
      wind_speed_10m: 14.2,
      wind_direction_10m: 120,
    },
  },
  los_angeles: {
    meta: DEMO_PRESETS[4],
    amp: 0.22,
    base: {
      us_aqi: 82,
      european_aqi: 48,
      pm2_5: 22.4,
      pm10: 38.6,
      nitrogen_dioxide: 39.5,
      ozone: 108.0,
      sulphur_dioxide: 6.2,
      carbon_monoxide: 520,
      dust: 16.0,
      temperature_2m: 27.5,
      relative_humidity_2m: 42,
      wind_speed_10m: 8.6,
      wind_direction_10m: 265,
    },
  },
  severe_spike: {
    meta: DEMO_PRESETS[5],
    amp: 0.12,
    base: {
      us_aqi: 355,
      european_aqi: 168,
      pm2_5: 278.0,
      pm10: 396.0,
      nitrogen_dioxide: 96.0,
      ozone: 74.0,
      sulphur_dioxide: 38.0,
      carbon_monoxide: 2400,
      dust: 90.0,
      temperature_2m: 19.5,
      relative_humidity_2m: 78,
      wind_speed_10m: 2.8,
      wind_direction_10m: 310,
    },
  },
};

export function getDemoSnapshot(preset: PresetKey, customName?: string): AirQualityBundle {
  const entry = SNAPSHOT_BASES[preset];
  const hourly = build48hSeries(entry.base, entry.amp);
  return {
    dataSource: "offline-snapshot",
    location: {
      name: customName || entry.meta.label,
      latitude: entry.meta.latitude,
      longitude: entry.meta.longitude,
      timezone: entry.meta.timezone,
    },
    current: hourly[0],
    hourly,
  };
}

export function getNearestDemoSnapshot(lat: number, lon: number, customName?: string): AirQualityBundle {
  let bestKey: PresetKey = "taloja_midc";
  let bestDist = Infinity;

  for (const preset of DEMO_PRESETS) {
    if (preset.key === "severe_spike") continue;
    const d = Math.hypot(lat - preset.latitude, lon - preset.longitude);
    if (d < bestDist) {
      bestDist = d;
      bestKey = preset.key;
    }
  }

  return getDemoSnapshot(bestKey, customName);
}
