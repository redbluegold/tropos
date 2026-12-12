import { z } from "zod";

export const UserProfileSchema = z.enum([
  "general",
  "asthma_respiratory",
  "outdoor_athlete",
  "elderly_child",
]);
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const ActivitySchema = z.enum([
  "walking",
  "running_cycling",
  "kids_play",
  "commuting",
  "indoor_windows_open",
]);
export type ActivityType = z.infer<typeof ActivitySchema>;

export const MaskTypeSchema = z.enum([
  "none",
  "surgical",
  "n95_kn95",
  "indoor_hepa",
]);
export type MaskType = z.infer<typeof MaskTypeSchema>;

export const AqiScaleSchema = z.enum(["us_epa", "eu_eaqi", "in_cpcb"]);
export type AqiScale = z.infer<typeof AqiScaleSchema>;

export const PresetKeySchema = z.enum([
  "taloja_midc",
  "new_delhi",
  "london",
  "tokyo",
  "los_angeles",
  "severe_spike",
]);
export type PresetKey = z.infer<typeof PresetKeySchema>;

export const GeoQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Search query must be at least 2 characters")
    .max(80, "Search query is too long")
    .regex(/^[a-zA-Z0-9\s,.\-']+$/, "Query contains unsupported characters"),
});

export function sanitizeLocationName(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9\s,.\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned.length >= 2 ? cleaned : "Selected Location";
}

export const AirQualityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  preset: PresetKeySchema.optional(),
  name: z.string().trim().max(80).optional(),
});

export const LocationContextQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export const LocationContextSchema = z.object({
  resolvedName: z.string().min(2).max(120),
  regionId: z.string().min(2).max(60),
  corridorLabel: z.string().min(2).max(120),
  landUseTags: z.array(z.string().max(40)).max(6),
  nearbyFeatures: z.array(z.string().max(120)).max(6),
  regionalSummary: z.string().min(10).max(500),
  isIndianIndustrialOrUrban: z.boolean(),
  source: z.enum(["live-osm", "regional-fallback"]),
});
export type LocationContext = z.infer<typeof LocationContextSchema>;

export const PollutantsSchema = z.object({
  pm2_5: z.number().min(0).max(2000),
  pm10: z.number().min(0).max(3000),
  nitrogen_dioxide: z.number().min(0).max(2000),
  ozone: z.number().min(0).max(2000),
  sulphur_dioxide: z.number().min(0).max(2000),
  carbon_monoxide: z.number().min(0).max(50000),
  dust: z.number().min(0).max(3000).default(0),
});
export type Pollutants = z.infer<typeof PollutantsSchema>;

export const WeatherSchema = z.object({
  temperature_2m: z.number().min(-60).max(60),
  relative_humidity_2m: z.number().min(0).max(100),
  wind_speed_10m: z.number().min(0).max(200),
  wind_direction_10m: z.number().min(0).max(360),
});
export type Weather = z.infer<typeof WeatherSchema>;

export const HourlyPointSchema = PollutantsSchema.merge(WeatherSchema).extend({
  time: z.string(),
  us_aqi: z.number().min(0).max(1000),
  european_aqi: z.number().min(0).max(1000),
});
export type HourlyPoint = z.infer<typeof HourlyPointSchema>;

export const AirQualityBundleSchema = z.object({
  dataSource: z.enum(["live", "stale-cache", "offline-snapshot"]),
  location: z.object({
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string(),
  }),
  current: HourlyPointSchema,
  hourly: z.array(HourlyPointSchema),
});
export type AirQualityBundle = z.infer<typeof AirQualityBundleSchema>;

export const AnalyzeRequestSchema = z.object({
  locationName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .transform(sanitizeLocationName),
  pollutants: PollutantsSchema,
  weather: WeatherSchema,
  userProfile: UserProfileSchema,
  activity: ActivitySchema,
  durationMinutes: z.number().int().min(15).max(120),
  maskType: MaskTypeSchema,
  areaContext: LocationContextSchema.optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const ContributingFactorSchema = z.object({
  factor: z.string().min(2).max(120),
  confidence: z.enum(["high", "medium", "low"]),
  evidence: z.string().min(4).max(240),
});

export const AnalyzeResponseSchema = z.object({
  engine: z.enum(["gemini-ai", "deterministic-fallback"]),
  plain_english_summary: z.string().min(10).max(600),
  likely_contributing_factors: z
    .array(ContributingFactorSchema)
    .min(1)
    .max(4),
  health_risks: z.array(z.string().min(4).max(240)).min(1).max(4),
  actionable_advice: z.array(z.string().min(4).max(240)).length(3),
  sustainability_action: z.string().min(4).max(240),
  institutional_efforts: z.array(z.string().min(8).max(260)).min(3).max(4),
  personal_reduction_steps: z.object({
    immediate_protection: z.array(z.string().min(6).max(220)).min(2).max(4),
    community_emission_steps: z.array(z.string().min(6).max(220)).min(2).max(4),
  }),
  reasoning_trace: z.string().min(10).max(900),
});
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;

export const OpenMeteoGeocodeSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional().default(""),
        admin1: z.string().optional().default(""),
      })
    )
    .optional()
    .default([]),
});

export const OpenMeteoAirQualitySchema = z.object({
  timezone: z.string().optional().default("UTC"),
  current: z.object({
    us_aqi: z.number().nullable().optional(),
    european_aqi: z.number().nullable().optional(),
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
    nitrogen_dioxide: z.number().nullable().optional(),
    ozone: z.number().nullable().optional(),
    sulphur_dioxide: z.number().nullable().optional(),
    carbon_monoxide: z.number().nullable().optional(),
    dust: z.number().nullable().optional(),
  }),
  hourly: z.object({
    time: z.array(z.string()),
    us_aqi: z.array(z.number().nullable()).optional(),
    european_aqi: z.array(z.number().nullable()).optional(),
    pm2_5: z.array(z.number().nullable()).optional(),
    pm10: z.array(z.number().nullable()).optional(),
    nitrogen_dioxide: z.array(z.number().nullable()).optional(),
    ozone: z.array(z.number().nullable()).optional(),
    sulphur_dioxide: z.array(z.number().nullable()).optional(),
    carbon_monoxide: z.array(z.number().nullable()).optional(),
    dust: z.array(z.number().nullable()).optional(),
  }),
});

export const OpenMeteoWeatherSchema = z.object({
  current: z.object({
    temperature_2m: z.number().nullable().optional(),
    relative_humidity_2m: z.number().nullable().optional(),
    wind_speed_10m: z.number().nullable().optional(),
    wind_direction_10m: z.number().nullable().optional(),
  }),
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: z.array(z.number().nullable()).optional(),
    relative_humidity_2m: z.array(z.number().nullable()).optional(),
    wind_speed_10m: z.array(z.number().nullable()).optional(),
    wind_direction_10m: z.array(z.number().nullable()).optional(),
  }),
});
