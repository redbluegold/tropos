import { describe, expect, it } from "vitest";
import { calculateCumulativeHealthImpact } from "@/lib/healthImpact";

describe("Cumulative Body-Damage & Organ Impact Simulator", () => {
  it("computes cigarette equivalence, cumulative mass, and WHO multiple accurately", () => {
    const report = calculateCumulativeHealthImpact({
      pm25UgM3: 110,
      elapsedDays: 1,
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

  it("escalates organ scores, risk tiers, and unlocked conditions from Day 1 to 5 Years at 45 ug/m3", () => {
    const day1 = calculateCumulativeHealthImpact({
      pm25UgM3: 45,
      elapsedDays: 1,
      dailyHours: 6,
      activity: "walking",
      maskType: "none",
    });

    const year5 = calculateCumulativeHealthImpact({
      pm25UgM3: 45,
      elapsedDays: 1825,
      dailyHours: 6,
      activity: "walking",
      maskType: "none",
    });

    const lungDay1 = day1.organs.find((o) => o.id === "deep_lungs")!;
    const lungYear5 = year5.organs.find((o) => o.id === "deep_lungs")!;
    const heartYear5 = year5.organs.find((o) => o.id === "heart_bloodstream")!;

    expect(lungYear5.score).toBeGreaterThan(lungDay1.score);
    expect(lungYear5.rotLevel).toBeGreaterThanOrEqual(0.85);
    expect(["High Chronic Risk", "Severe Damage"]).toContain(lungYear5.riskLevel);
    expect(["High Chronic Risk", "Severe Damage"]).toContain(heartYear5.riskLevel);
    expect(lungYear5.activeConditions.length).toBeGreaterThan(lungDay1.activeConditions.length);
    expect(year5.totalConditionsTriggered).toBeGreaterThan(day1.totalConditionsTriggered);
    expect(year5.lungHealthPct).toBeLessThan(35);

    const n95Year5 = calculateCumulativeHealthImpact({
      pm25UgM3: 45,
      elapsedDays: 1825,
      dailyHours: 6,
      activity: "walking",
      maskType: "n95_kn95",
    });
    const lungN95 = n95Year5.organs.find((o) => o.id === "deep_lungs")!;
    expect(n95Year5.protectionReversalPct).toBe(88);
    expect(lungN95.score).toBeLessThan(lungYear5.score);
    expect(n95Year5.lungHealthPct).toBeGreaterThan(year5.lungHealthPct);
  });
});
