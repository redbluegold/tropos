import { describe, expect, it } from "vitest";
import {
  calculateInhaledPm25DoseUg,
  compareExposureScenarios,
  simulateWhatIfScenario,
} from "@/lib/exposure";

describe("Personal PM2.5 exposure dose & What-If simulator", () => {
  it("computes inhaled PM2.5 dose using ventilation, duration, and filtration", () => {
    const walkingNoMask = calculateInhaledPm25DoseUg({
      pm25UgM3: 100,
      activity: "walking",
      durationMinutes: 60,
      maskType: "none",
    });
    // 0.015 m3/min * 100 ug/m3 * 60 min * 1.0 = 90 ug
    expect(walkingNoMask).toBe(90);

    const walkingN95 = calculateInhaledPm25DoseUg({
      pm25UgM3: 100,
      activity: "walking",
      durationMinutes: 60,
      maskType: "n95_kn95",
    });
    expect(walkingN95).toBe(10.8);
  });

  it("computes timing and mask exposure reduction percentages", () => {
    const result = compareExposureScenarios({
      currentPm25: 120,
      bestWindowPm25: 40,
      activity: "running_cycling",
      durationMinutes: 30,
      maskType: "none",
    });

    expect(result.nowDoseUg).toBeGreaterThan(result.bestWindowDoseUg);
    expect(result.timingReductionPct).toBe(67);
    expect(result.maskReductionPct).toBe(88);
    expect(result.combinedReductionPct).toBeGreaterThan(90);
  });

  it("recalculates projected PM2.5 and dose in What-If simulator", () => {
    const sim = simulateWhatIfScenario({
      baselinePm25: 150,
      trafficReductionPct: 50,
      windBoostKmh: 15,
      activity: "walking",
      durationMinutes: 45,
      baselineMask: "none",
      simulatedMask: "n95_kn95",
    });

    expect(sim.projectedPm25).toBeLessThan(sim.baselinePm25);
    expect(sim.projectedUsAqi).toBeLessThan(sim.baselineUsAqi);
    expect(sim.doseReductionPct).toBeGreaterThan(85);
    expect(sim.dailyCo2AvoidedKg).toBe(1920);
  });

  it("computes zero CO2 avoided when traffic reduction is 0%", () => {
    const sim = simulateWhatIfScenario({
      baselinePm25: 80,
      trafficReductionPct: 0,
      windBoostKmh: 0,
      activity: "walking",
      durationMinutes: 30,
      baselineMask: "none",
      simulatedMask: "none",
    });

    expect(sim.dailyCo2AvoidedKg).toBe(0);
  });
});
