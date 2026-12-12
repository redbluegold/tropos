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
  "5y": { label: "5 Years", daysEquivalent: 1825, shortLabel: "5 Yr" },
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
  | "High Chronic Risk"
  | "Severe Damage";

export interface OrganImpact {
  id: OrganId;
  name: string;
  riskLevel: OrganRiskLevel;
  score: number; // 0..100
  rotLevel: number; // 0..1
  effectSummary: string;
  activeConditions: string[];
}

export interface HealthImpactReport {
  elapsedDays: number;
  effectivePm25: number;
  whoAnnualMultiple: number;
  cigarettesPerDay: number;
  totalEquivalentCigarettes: number;
  cumulativeInhaledMg: number;
  unprotectedCumulativeMg: number;
  protectionReversalPct: number;
  lungHealthPct: number;
  totalConditionsTriggered: number;
  organs: OrganImpact[];
  disclaimer: string;
}

function classifyOrganRisk(score: number): OrganRiskLevel {
  if (score < 20) return "Minimal";
  if (score < 43) return "Irritation";
  if (score < 65) return "Elevated Strain";
  if (score < 83) return "High Chronic Risk";
  return "Severe Damage";
}

const ORGAN_CONDITION_LADDER: Record<
  OrganId,
  Array<{ minScore: number; label: string }>
> = {
  deep_lungs: [
    { minScore: 0, label: "Normal alveolar gas exchange" },
    { minScore: 18, label: "Mild peripheral airway irritation" },
    { minScore: 38, label: "Bronchial mucus buildup & reduced FEV1" },
    { minScore: 62, label: "Carbon soot deposition (anthracosis) & bronchitis risk" },
    { minScore: 82, label: "Alveolar scarring, accelerated lung-aging & COPD risk" },
  ],
  heart_bloodstream: [
    { minScore: 0, label: "Baseline vascular endothelial tone" },
    { minScore: 20, label: "Transient vascular oxidative stress" },
    { minScore: 42, label: "Elevated resting heart rate & arterial stiffness" },
    { minScore: 64, label: "Systemic microvascular inflammation & BP strain" },
    { minScore: 82, label: "High chronic cardiovascular & ischemic stress risk" },
  ],
  upper_airways: [
    { minScore: 0, label: "Intact mucociliary clearance" },
    { minScore: 16, label: "Throat scratchiness & occasional cough" },
    { minScore: 40, label: "Tracheal mucosal redness & phlegm hypersecretion" },
    { minScore: 64, label: "Persistent bronchial hyper-responsiveness" },
    { minScore: 84, label: "Chronic laryngitis & impaired ciliary defense" },
  ],
  eyes_sinuses: [
    { minScore: 0, label: "Comfortable tear film & nasal mucosa" },
    { minScore: 16, label: "Eye stinging & mild sinus congestion" },
    { minScore: 40, label: "Allergic rhinitis & nasal mucosal swelling" },
    { minScore: 66, label: "Chronic rhinosinusitis & dry-eye flare-ups" },
  ],
  brain_focus: [
    { minScore: 0, label: "Normal neuro-cognitive baseline" },
    { minScore: 22, label: "Mild fatigue or headache in stagnant air" },
    { minScore: 45, label: "Reduced attention span & afternoon brain fog" },
    { minScore: 68, label: "Chronic neuro-inflammatory load & sleep disruption" },
  ],
};

function getUnlockedConditions(id: OrganId, score: number): string[] {
  const ladder = ORGAN_CONDITION_LADDER[id];
  if (score < 16) {
    return [ladder[0].label];
  }
  return ladder.slice(1).filter((item) => score >= item.minScore).map((item) => item.label);
}

export function formatElapsedDaysLabel(elapsedDays: number): string {
  if (elapsedDays < 1) {
    const hrs = Math.max(1, Math.round(elapsedDays * 24));
    return `${hrs} Hour${hrs === 1 ? "" : "s"}`;
  }
  if (elapsedDays < 30) {
    const d = Math.round(elapsedDays);
    return `Day ${d}`;
  }
  if (elapsedDays < 365) {
    const m = Math.max(1, Math.round(elapsedDays / 30));
    return `${m} Month${m === 1 ? "" : "s"}`;
  }
  const y = (elapsedDays / 365).toFixed(1).replace(/\.0$/, "");
  return `${y} Year${y === "1" ? "" : "s"}`;
}

export function calculateCumulativeHealthImpact(params: {
  pm25UgM3: number;
  horizon?: ExposureHorizon;
  elapsedDays?: number;
  dailyHours: number; // 1..24
  activity: ActivityType;
  maskType: MaskType;
}): HealthImpactReport {
  const act = ACTIVITY_VENTILATION_M3_PER_MIN[params.activity];
  const mask = MASK_FILTRATION_FACTOR[params.maskType];
  const clampedHours = Math.min(24, Math.max(1, params.dailyHours));

  const resolvedDays =
    params.elapsedDays !== undefined
      ? Math.min(1825, Math.max(2 / 24, params.elapsedDays))
      : HORIZON_META[params.horizon ?? "1y"].daysEquivalent;

  const ambientPm25 = Math.max(0, params.pm25UgM3) * act.indoorFactor;
  const effectivePm25 = Number((ambientPm25 * mask.penetration).toFixed(1));

  // Berkeley Earth benchmark: ~22 ug/m3 PM2.5 over 24h ≈ 1 cigarette/day
  const timeShare = clampedHours / 24;
  const cigarettesPerDay = Number(((effectivePm25 / 22) * timeShare).toFixed(2));

  const effectiveExposureHours =
    resolvedDays < 1 ? resolvedDays * 24 : resolvedDays * clampedHours;

  const totalEquivalentCigarettes = Number(
    ((effectivePm25 / 22) * (effectiveExposureHours / 24)).toFixed(1)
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

  // Calibrated cumulative dose index: scales smoothly from Day 1 -> 5 Years (1825 days)
  const activityFactor = Math.min(1.5, Math.max(0.75, act.rateM3PerMin / 0.015));
  const hourWeight = 0.45 + 0.55 * timeShare;
  const timeFactor = Math.pow(Math.max(0.083, resolvedDays), 0.42);
  const doseIndex = effectivePm25 * timeFactor * hourWeight * (0.72 + 0.28 * activityFactor);

  const organWeights: Array<{ id: OrganId; name: string; weight: number }> = [
    { id: "deep_lungs", name: "Deep Lungs / Alveoli", weight: 1.18 },
    { id: "heart_bloodstream", name: "Heart & Bloodstream", weight: 1.02 },
    { id: "upper_airways", name: "Upper Airways", weight: 0.92 },
    { id: "eyes_sinuses", name: "Eyes & Sinuses", weight: 0.78 },
    { id: "brain_focus", name: "Brain & Focus", weight: 0.72 },
  ];

  const organs: OrganImpact[] = organWeights.map((ow) => {
    const rawScore = 100 * (1 - Math.exp(-(doseIndex * ow.weight) / 275));
    const score = Math.min(99, Math.max(0, Math.round(rawScore)));
    const riskLevel = classifyOrganRisk(score);
    const activeConditions = getUnlockedConditions(ow.id, score);
    return {
      id: ow.id,
      name: ow.name,
      riskLevel,
      score,
      rotLevel: Number((score / 100).toFixed(2)),
      effectSummary: activeConditions[activeConditions.length - 1] ?? "",
      activeConditions,
    };
  });

  const deepLungScore = organs.find((o) => o.id === "deep_lungs")?.score ?? 0;
  const lungHealthPct = Math.max(8, Math.min(100, Math.round(100 - deepLungScore * 0.86)));
  const totalConditionsTriggered = organs.reduce(
    (sum, o) => sum + (o.score >= 16 ? o.activeConditions.length : 0),
    0
  );

  return {
    elapsedDays: resolvedDays,
    effectivePm25,
    whoAnnualMultiple,
    cigarettesPerDay,
    totalEquivalentCigarettes,
    cumulativeInhaledMg,
    unprotectedCumulativeMg,
    protectionReversalPct,
    lungHealthPct,
    totalConditionsTriggered,
    organs,
    disclaimer:
      "Educational estimate derived from WHO PM2.5 guidelines (5 µg/m³ annual), EPA ventilation rates, and Berkeley Earth cigarette-equivalence (~22 µg/m³ = 1 cig/day). Not a medical diagnosis.",
  };
}
