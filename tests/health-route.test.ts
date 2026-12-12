import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";

describe("/api/health route", () => {
  it("returns status ok, timestamp, aiMode, and cacheEntries", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      status: string;
      timestamp: string;
      aiMode: string;
      cacheEntries: number;
    };
    expect(data.status).toBe("ok");
    expect(typeof data.timestamp).toBe("string");
    expect(["gemini-configured", "deterministic-fallback"]).toContain(data.aiMode);
    expect(typeof data.cacheEntries).toBe("number");
  });
});
