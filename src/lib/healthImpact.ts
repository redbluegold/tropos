import { ACTIVITY_VENTILATION_M3_PER_MIN, MASK_FILTRATION_FACTOR } from "./exposure";
import type { ActivityType, MaskType } from "./schemas";

export type ExposureHorizon = "2h" | "24h" | "1m" | "1y" | "5y";

export const HORIZON_META: Record<
  ExposureHorizon,
  { label: string; daysEquivalent: number; shortLabel: string }
> = {
  "2h": { label: "2 Hours", daysEquivalent: 2 / 24, shortLabel: "2h" },
  "24h": { label: "24 Hours", daysEquivalent: 1, shortLabel: "24h" },
  "1m": { label: "1 Month", daysEquivalent: 30, shortLabel: "1 Mo" },
  "1y": { label: "1 Year", daysEquivalent: 365, shortLabel: "1 Yr" },
  "5y": { label: "5 Years", daysEquivalent: 365 * 5, shortLabel: "5 Yr" },
};

export type OrganId =
  | "eyes_sinuses"
  | "upper_airways"
  | "deep_lungs"
  | "heart_bloodstream"
  | "brain_focus";

export type OrganRiskLevel =
  | "Minimal"
  | "Irritation"
  | "Elevated Strain"
  | "High Chronic Risk";

export interface OrganImpact {
  id: OrganId;
  name: string;
  riskLevel: OrganRiskLevel;
  score: number; // 0..100
  effectSummary: string;
}

export interface HealthImpactReport {
  effectivePm25: number;
  whoAnnualMultiple: number;
  cigarettesPerDay: number;
  totalEquivalentCigarettes: number;
  cumulativeInhaledMg: number;
  unprotectedCumulativeMg: number;
  protectionReversalPct: number;
  organs: OrganImpact[];
  disclaimer: string;
}

function classifyOrganRisk(score: number): OrganRiskLevel {
  if (score < 22) return "Minimal";
  if (score < 48) return "Irritation";
  if (score < 74) return "Elevated Strain";
  return "High Chronic Risk";
}

function describeOrganEffect(
  organ: OrganId,
  risk: OrganRiskLevel,
  horizon: ExposureHorizon
): string {
  const isLongTerm = horizon === "1m" || horizon === "1y" || horizon === "5y";
  switch (organ) {
    case "eyes_sinuses":
      if (risk === "Minimal") return "Tear film and nasal mucosa remain comfortable.";
      if (risk === "Irritation") return "Mild eye stinging, dryness, or sinus congestion.";
      return isLongTerm
        ? "Recurring allergic rhinitis, dry eyes, and chronic sinus inflammation."
        : "Noticeable eye watering, nasal irritation, and throat scratchiness.";
    case "upper_airways":
      if (risk === "Minimal") return "Normal mucociliary clearance in throat and bronchi.";
      if (risk === "Irritation") return "Short-term coughing or bronchial sensitivity during exertion.";
      return isLongTerm
        ? "Persistent airway inflammation, reduced FEV1, and higher bronchitis risk."
        : "Acute airway constriction and wheezing trigger for sensitive lungs.";
    case "deep_lungs":
      if (risk === "Minimal") return "Alveolar gas exchange remains unburdened.";
      if (risk === "Irritation") return "Fine PM2.5 reaches lower bronchioles; mild clearance load.";
      return isLongTerm
        ? "Chronic alveolar oxidative stress and accelerated lung-function decline."
        : "Deep-lung particulate deposition causing tightness or asthma flare-ups.";
    case "heart_bloodstream":
      if (risk === "Minimal") return "Minimal systemic vascular inflammatory response.";
      if (risk === "Irritation") return "Subtle transient rise in vascular oxidative markers.";
      return isLongTerm
        ? "Elevated long-term cardiovascular strain, arterial stiffness, and BP stress."
        : "Ultrafine particle translocation raising short-term vascular strain.";
    case "brain_focus":
      if (risk === "Minimal") return "No measurable air-quality cognitive drag.";
      if (risk === "Irritation") return "Possible mild fatigue or headache in stagnant indoor/street air.";
      return isLongTerm
        ? "Chronic neuro-inflammatory load linked to fatigue and reduced cognitive stamina."
        : "Headache, sluggishness, and reduced concentration during high-PM2.5 spikes.";
  }
}

export function calculateCumulativeHealthImpact(params: {
  pm25UgM3: number;
  horizon: ExposureHorizon;
  dailyHours: number; // 1..24
  activity: ActivityType;
  maskType: MaskType;
}): HealthImpactReport {
  const act = ACTIVITY_VENTILATION_M3_PER_MIN[params.activity];
  const mask = MASK_FILTRATION_FACTOR[params.maskType];
  const clampedHours = Math.min(24, Math.max(1, params.dailyHours));

  const ambientPm25 = Math.max(0, params.pm25UgM3) * act.indoorFactor;
  const effectivePm25 = Number((ambientPm25 * mask.penetration).toFixed(1));

  // Berkeley Earth benchmark: ~22 ug/m3 PM2.5 over 24h ≈ 1 cigarette/day
  const timeShare = clampedHours / 24;
  const cigarettesPerDay = Number(((effectivePm25 / 22) * timeShare).toFixed(2));

  const horizonDays = HORIZON_META[params.horizon].daysEquivalent;
  const effectiveExposureHours =
    params.horizon === "2h"
      ? 2
      : params.horizon === "24h"
        ? clampedHours
        : horizonDays * clampedHours;

  const totalEquivalentCigarettes = Number(
    (
      (effectivePm25 / 22) *
      (effectiveExposureHours / 24)
    ).toFixed(1)
  );

  // Mass inhaled in milligrams (1 mg = 1000 ug)
  const minutes = effectiveExposureHours * 60;
  const cumulativeInhaledMg = Number(
    ((act.rateM3PerMin * effectivePm25 * minutes) / 1000).toFixed(2)
  );
  const unprotectedCumulativeMg = Number(
    ((act.rateM3PerMin * ambientPm25 * minutes) / 1000).toFixed(2)
  );

  const protectionReversalPct =
    unprotectedCumulativeMg > 0
      ? Math.max(
          0,
          Math.round(
            ((unprotectedCumulativeMg - cumulativeInhaledMg) / unprotectedCumulativeMg) * 100
          )
        )
      : 0;

  // WHO Annual PM2.5 Guideline = 5 ug/m3
  const whoAnnualMultiple = Number((effectivePm25 / 5).toFixed(1));

  // Duration multiplier scales organ strain from acute (2h) to multi-year (5y)
  const horizonMultiplier: Record<ExposureHorizon, number> = {
    "2h": 0.45,
    "24h": 0.65,
    "1m": 0.9,
    "1y": 1.15,
    "5y": 1.35,
  };
  const baseDoseScore = Math.min(95, (effectivePm25 / 110) * 70 * horizonMultiplier[params.horizon]);

  const organWeights: Array<{ id: OrganId; name: string; weight: number }> = [
    { id: "eyes_sinuses", name: "Eyes & Sinuses", weight: 0.95 },
    { id: "upper_airways", name: "Upper Airways", weight: 1.1 },
    { id: "deep_lungs", name: "Deep Lungs / Alveoli", weight: 1.2 },
    { id: "heart_bloodstream", name: "Heart & Bloodstream", weight: 0.9 },
    { id: "brain_focus", name: "Brain & Focus", weight: 0.78 },
  ];

  const organs: OrganImpact[] = organWeights.map((ow) => {
    const score = Math.min(100, Math.round(baseDoseScore * ow.weight));
    const riskLevel = classifyOrganRisk(score);
    return {
      id: ow.id,
      name: ow.name,
      riskLevel,
      score,
      effectSummary: describeOrganEffect(ow.id, riskLevel, params.horizon),
    };
  });

  return {
    effectivePm25,
    whoAnnualMultiple,
    cigarettesPerDay,
    totalEquivalentCigarettes,
    cumulativeInhaledMg,
    unprotectedCumulativeMg,
    protectionReversalPct,
    organs,
    disclaimer:
      "Educational estimate derived from WHO PM2.5 guidelines (5 µg/m³ annual), EPA ventilation rates, and Berkeley Earth cigarette-equivalence (~22 µg/m³ = 1 cig/day). Not a medical diagnosis.",
  };
}
