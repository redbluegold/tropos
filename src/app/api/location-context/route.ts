import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchJsonWithRetry } from "@/lib/fetchWithRetry";
import {
  classifyOverpassElements,
  getDeterministicLocationContext,
  isCoordinatesInIndia,
} from "@/lib/locationContext";
import { getClientIp } from "@/lib/rateLimit";
import {
  LocationContextQuerySchema,
  LocationContextSchema,
  sanitizeLocationName,
} from "@/lib/schemas";
import { locationContextCache, locationContextLimiter } from "@/lib/serverState";

export const dynamic = "force-dynamic";

const NominatimSchema = z.object({
  display_name: z.string().optional(),
  address: z
    .object({
      suburb: z.string().optional(),
      neighbourhood: z.string().optional(),
      city: z.string().optional(),
      town: z.string().optional(),
      village: z.string().optional(),
      state_district: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
    })
    .optional(),
});

const OverpassSchema = z.object({
  elements: z
    .array(
      z.object({
        tags: z.record(z.string(), z.string()).optional(),
      })
    )
    .optional()
    .default([]),
});

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rate = locationContextLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const parsed = LocationContextQuerySchema.safeParse({
    lat: request.nextUrl.searchParams.get("lat"),
    lon: request.nextUrl.searchParams.get("lon"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid coordinates for location context." },
      { status: 400 }
    );
  }

  const { lat, lon } = parsed.data;
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = locationContextCache.getFresh(cacheKey);
  if (cached) {
    return NextResponse.json(cached, { status: 200 });
  }

  const fallback = getDeterministicLocationContext(lat, lon);

  try {
    const nomUrl = new URL("https://nominatim.openstreetmap.org/reverse");
    nomUrl.searchParams.set("lat", String(lat));
    nomUrl.searchParams.set("lon", String(lon));
    nomUrl.searchParams.set("format", "jsonv2");
    nomUrl.searchParams.set("zoom", "14");

    const overpassQuery = `[out:json][timeout:4];(way["landuse"~"industrial|quarry|landfill"](around:3500,${lat},${lon});node["man_made"="works"](around:3500,${lat},${lon});way["power"="plant"](around:3500,${lat},${lon});way["highway"~"motorway|trunk"](around:2500,${lat},${lon}););out tags 15;`;
    const overpassUrl = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(overpassQuery)}`;

    const [nomRes, overRes] = await Promise.allSettled([
      fetchJsonWithRetry<unknown>(nomUrl.toString(), {
        timeoutMs: 4800,
        maxRetries: 1,
        init: {
          headers: {
            "User-Agent": "Tropos-Hackathon-App/1.0",
          },
        },
      }),
      fetchJsonWithRetry<unknown>(overpassUrl, {
        timeoutMs: 4800,
        maxRetries: 0,
      }),
    ]);

    let resolvedName = fallback.resolvedName;
    if (nomRes.status === "fulfilled") {
      const nom = NominatimSchema.safeParse(nomRes.value);
      if (nom.success && nom.data.address) {
        const a = nom.data.address;
        const parts = [
          a.suburb ?? a.neighbourhood ?? a.village ?? a.town,
          a.city ?? a.state_district,
          a.state ?? a.country,
        ].filter(Boolean);
        if (parts.length > 0) {
          resolvedName = sanitizeLocationName(parts.join(", "));
        }
      }
    }

    let landUseTags = fallback.landUseTags;
    let nearbyFeatures = fallback.nearbyFeatures;
    let source: "live-osm" | "regional-fallback" = fallback.source;

    if (overRes.status === "fulfilled") {
      const over = OverpassSchema.safeParse(overRes.value);
      if (over.success && over.data.elements.length > 0) {
        const classified = classifyOverpassElements(over.data.elements);
        if (classified.landUseTags.length > 0) {
          landUseTags = Array.from(
            new Set([...classified.landUseTags, ...fallback.landUseTags])
          ).slice(0, 6);
          nearbyFeatures =
            classified.nearbyFeatures.length > 0
              ? classified.nearbyFeatures
              : fallback.nearbyFeatures;
          source = "live-osm";
        }
      }
    } else if (nomRes.status === "fulfilled") {
      source = "live-osm";
    }

    const corridorLabel =
      fallback.regionId !== "india_general" && fallback.regionId !== "global_general"
        ? fallback.corridorLabel
        : landUseTags.includes("industrial")
          ? "Industrial & Manufacturing Corridor"
          : landUseTags.includes("quarry")
            ? "Quarrying & Particulate Belt"
            : landUseTags.includes("highway")
              ? "Major Arterial Freight Corridor"
              : fallback.corridorLabel;

    const result = LocationContextSchema.parse({
      resolvedName,
      regionId: fallback.regionId,
      corridorLabel,
      landUseTags,
      nearbyFeatures,
      regionalSummary: fallback.regionalSummary,
      isIndianIndustrialOrUrban:
        fallback.isIndianIndustrialOrUrban || isCoordinatesInIndia(lat, lon),
      source,
    });

    locationContextCache.set(cacheKey, result);
    return NextResponse.json(result, { status: 200 });
  } catch {
    locationContextCache.set(cacheKey, fallback);
    return NextResponse.json(fallback, { status: 200 });
  }
}
