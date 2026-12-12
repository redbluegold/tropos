import { NextRequest, NextResponse } from "next/server";
import { getDemoSnapshot, getNearestDemoSnapshot } from "@/lib/demoSnapshots";
import { fetchJsonWithRetry } from "@/lib/fetchWithRetry";
import { getClientIp } from "@/lib/rateLimit";
import {
  AirQualityBundleSchema,
  AirQualityQuerySchema,
  OpenMeteoAirQualitySchema,
  OpenMeteoWeatherSchema,
  sanitizeLocationName,
  type AirQualityBundle,
  type HourlyPoint,
} from "@/lib/schemas";
import { airQualityCache, airQualityLimiter } from "@/lib/serverState";

export const dynamic = "force-dynamic";

function numOr(val: number | null | undefined, fallback = 0): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rate = airQualityLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const parsed = AirQualityQuerySchema.safeParse({
    lat: request.nextUrl.searchParams.get("lat"),
    lon: request.nextUrl.searchParams.get("lon"),
    preset: request.nextUrl.searchParams.get("preset") ?? undefined,
    name: request.nextUrl.searchParams.get("name") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid coordinates. Latitude must be [-90, 90] and longitude [-180, 180]." },
      { status: 400 }
    );
  }

  const { lat, lon, preset, name } = parsed.data;
  const cleanName = name ? sanitizeLocationName(name) : undefined;

  if (preset === "severe_spike") {
    return NextResponse.json(getDemoSnapshot("severe_spike", cleanName), { status: 200 });
  }

  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cachedFresh = airQualityCache.getFresh(cacheKey);
  if (cachedFresh) {
    return NextResponse.json(
      {
        ...cachedFresh,
        location: {
          ...cachedFresh.location,
          name: cleanName ?? cachedFresh.location.name,
        },
      },
      { status: 200 }
    );
  }

  try {
    const aqUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
    aqUrl.searchParams.set("latitude", String(lat));
    aqUrl.searchParams.set("longitude", String(lon));
    aqUrl.searchParams.set(
      "current",
      "us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide,dust"
    );
    aqUrl.searchParams.set(
      "hourly",
      "us_aqi,european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide,dust"
    );
    aqUrl.searchParams.set("timezone", "auto");
    aqUrl.searchParams.set("forecast_days", "3");

    const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
    weatherUrl.searchParams.set("latitude", String(lat));
    weatherUrl.searchParams.set("longitude", String(lon));
    weatherUrl.searchParams.set(
      "current",
      "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m"
    );
    weatherUrl.searchParams.set(
      "hourly",
      "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m"
    );
    weatherUrl.searchParams.set("timezone", "auto");
    weatherUrl.searchParams.set("forecast_days", "3");

    const [rawAq, rawWeather] = await Promise.all([
      fetchJsonWithRetry<unknown>(aqUrl.toString(), { timeoutMs: 6500, maxRetries: 2 }),
      fetchJsonWithRetry<unknown>(weatherUrl.toString(), { timeoutMs: 6500, maxRetries: 2 }),
    ]);

    const aq = OpenMeteoAirQualitySchema.parse(rawAq);
    const wx = OpenMeteoWeatherSchema.parse(rawWeather);

    const hourlyCount = Math.min(48, aq.hourly.time.length, wx.hourly.time.length);
    const hourly: HourlyPoint[] = [];

    for (let i = 0; i < hourlyCount; i++) {
      hourly.push({
        time: aq.hourly.time[i],
        us_aqi: numOr(aq.hourly.us_aqi?.[i], 25),
        european_aqi: numOr(aq.hourly.european_aqi?.[i], 20),
        pm2_5: numOr(aq.hourly.pm2_5?.[i], 5),
        pm10: numOr(aq.hourly.pm10?.[i], 10),
        nitrogen_dioxide: numOr(aq.hourly.nitrogen_dioxide?.[i], 10),
        ozone: numOr(aq.hourly.ozone?.[i], 40),
        sulphur_dioxide: numOr(aq.hourly.sulphur_dioxide?.[i], 3),
        carbon_monoxide: numOr(aq.hourly.carbon_monoxide?.[i], 200),
        dust: numOr(aq.hourly.dust?.[i], 0),
        temperature_2m: numOr(wx.hourly.temperature_2m?.[i], 20),
        relative_humidity_2m: numOr(wx.hourly.relative_humidity_2m?.[i], 50),
        wind_speed_10m: numOr(wx.hourly.wind_speed_10m?.[i], 8),
        wind_direction_10m: numOr(wx.hourly.wind_direction_10m?.[i], 180),
      });
    }

    const current: HourlyPoint = {
      time: hourly[0]?.time ?? new Date().toISOString(),
      us_aqi: numOr(aq.current.us_aqi, hourly[0]?.us_aqi ?? 25),
      european_aqi: numOr(aq.current.european_aqi, hourly[0]?.european_aqi ?? 20),
      pm2_5: numOr(aq.current.pm2_5, hourly[0]?.pm2_5 ?? 5),
      pm10: numOr(aq.current.pm10, hourly[0]?.pm10 ?? 10),
      nitrogen_dioxide: numOr(aq.current.nitrogen_dioxide, hourly[0]?.nitrogen_dioxide ?? 10),
      ozone: numOr(aq.current.ozone, hourly[0]?.ozone ?? 40),
      sulphur_dioxide: numOr(aq.current.sulphur_dioxide, hourly[0]?.sulphur_dioxide ?? 3),
      carbon_monoxide: numOr(aq.current.carbon_monoxide, hourly[0]?.carbon_monoxide ?? 200),
      dust: numOr(aq.current.dust, hourly[0]?.dust ?? 0),
      temperature_2m: numOr(wx.current.temperature_2m, hourly[0]?.temperature_2m ?? 20),
      relative_humidity_2m: numOr(wx.current.relative_humidity_2m, hourly[0]?.relative_humidity_2m ?? 50),
      wind_speed_10m: numOr(wx.current.wind_speed_10m, hourly[0]?.wind_speed_10m ?? 8),
      wind_direction_10m: numOr(wx.current.wind_direction_10m, hourly[0]?.wind_direction_10m ?? 180),
    };

    const bundle: AirQualityBundle = AirQualityBundleSchema.parse({
      dataSource: "live",
      location: {
        name: cleanName ?? `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        latitude: lat,
        longitude: lon,
        timezone: aq.timezone,
      },
      current,
      hourly,
    });

    airQualityCache.set(cacheKey, bundle);
    return NextResponse.json(bundle, { status: 200 });
  } catch {
    const stale = airQualityCache.getStale(cacheKey);
    if (stale) {
      return NextResponse.json(
        {
          ...stale,
          dataSource: "stale-cache",
          location: {
            ...stale.location,
            name: cleanName ?? stale.location.name,
          },
        },
        { status: 200 }
      );
    }

    const snapshot = preset
      ? getDemoSnapshot(preset, cleanName)
      : getNearestDemoSnapshot(lat, lon, cleanName);
    return NextResponse.json(snapshot, { status: 200 });
  }
}
