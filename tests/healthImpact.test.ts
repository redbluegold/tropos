import { describe, expect, it } from "vitest";
import { calculateCumulativeHealthImpact } from "@/lib/healthImpact";

describe("Cumulative Body-Damage & Organ Impact Simulator", () => {
  it("computes cigarette equivalence, cumulative mass, and WHO multiple accurately", () => {
    const report = calculateCumulativeHealthImpact({
      pm25UgM3: 110,
      horizon: "24h",
      dailyHours: 24,
      activity: "walking",
      maskType: "none",
    });

    // 110 / 22 = 5.0 cigarettes/day
    expect(report.cigarettesPerDay).toBe(5);
    expect(report.totalEquivalentCigarettes).toBe(5);
    expect(report.whoAnnualMultiple).toBe(22);
    expect(report.protectionReversalPct).toBe(0);
    expect(report.organs).toHaveLength(5);
  });

  it("escalates organ risk tiers over multi-year horizons and reverses with N95", () => {
    const unprotected5y = calculateCumulativeHealthImpact({
      pm25UgM3: 110,
      horizon: "5y",
      dailyHours: 10,
      activity: "walking",
      maskType: "none",
    });
    const deepLungsUnprotected = unprotected5y.organs.find((o) => o.id === "deep_lungs");
    expect(deepLungsUnprotected?.riskLevel).toBe("High Chronic Risk");

    const n95Protected5y = calculateCumulativeHealthImpact({
      pm25UgM3: 110,
      horizon: "5y",
      dailyHours: 10,
      activity: "walking",
      maskType: "n95_kn95",
    });
    const deepLungsProtected = n95Protected5y.organs.find((o) => o.id === "deep_lungs");
    expect(n95Protected5y.protectionReversalPct).toBe(88);
    expect(n95Protected5y.cumulativeInhaledMg).toBeLessThan(unprotected5y.cumulativeInhaledMg);
    expect(deepLungsProtected?.riskLevel).toBe("Minimal");
  });
});
