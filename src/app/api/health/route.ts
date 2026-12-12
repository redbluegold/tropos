import { NextResponse } from "next/server";
import { airQualityCache } from "@/lib/serverState";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  return NextResponse.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
      aiMode: hasGeminiKey ? "gemini-configured" : "deterministic-fallback",
      cacheEntries: airQualityCache.size(),
    },
    { status: 200 }
  );
}
