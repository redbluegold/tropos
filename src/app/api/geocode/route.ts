import { NextRequest, NextResponse } from "next/server";
import { fetchJsonWithRetry } from "@/lib/fetchWithRetry";
import { getClientIp } from "@/lib/rateLimit";
import { GeoQuerySchema, OpenMeteoGeocodeSchema } from "@/lib/schemas";
import { geocodeLimiter } from "@/lib/serverState";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rate = geocodeLimiter.check(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const q = request.nextUrl.searchParams.get("q") ?? "";
  const parsed = GeoQuerySchema.safeParse({ q });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid search query. Use 2-80 alphanumeric characters." },
      { status: 400 }
    );
  }

  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", parsed.data.q);
    url.searchParams.set("count", "6");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");

    const raw = await fetchJsonWithRetry<unknown>(url.toString(), {
      timeoutMs: 6500,
      maxRetries: 2,
    });
    const validated = OpenMeteoGeocodeSchema.parse(raw);

    return NextResponse.json({ results: validated.results }, { status: 200 });
  } catch {
    return NextResponse.json({ results: [], fallback: true }, { status: 200 });
  }
}
