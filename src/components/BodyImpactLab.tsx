"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { AlertCircle, Cigarette, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { ACTIVITY_VENTILATION_M3_PER_MIN, MASK_FILTRATION_FACTOR } from "@/lib/exposure";
import {
  calculateCumulativeHealthImpact,
  formatElapsedDaysLabel,
  HORIZON_META,
  type ExposureHorizon,
  type OrganId,
  type OrganRiskLevel,
} from "@/lib/healthImpact";
import type { ActivityType, MaskType } from "@/lib/schemas";
import { AnimatedNumber } from "./AnimatedNumber";

const InteractiveBody3D = dynamic(() => import("@/components/InteractiveBody3D"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[470px] w-full items-center justify-center rounded-2xl border border-[#212936] bg-[#0E1116] text-xs text-slate-400 sm:h-[520px]">
      Loading NIH 3D anatomical models...
    </div>
  ),
});

interface BodyImpactLabProps {
  currentPm25: number;
  activity: ActivityType;
  onActivityChange: (activity: ActivityType) => void;
  maskType: MaskType;
  onMaskTypeChange: (mask: MaskType) => void;
}

const RISK_BADGE: Record<OrganRiskLevel, string> = {
  Minimal:
    "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200",
  Irritation:
    "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200",
  "Elevated Strain":
    "border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-700/60 dark:bg-orange-950/60 dark:text-orange-200",
  "High Chronic Risk":
    "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-700/60 dark:bg-rose-950/60 dark:text-rose-200",
  "Severe Damage":
    "border-red-500 bg-red-100 text-red-950 dark:border-red-500/60 dark:bg-red-950/80 dark:text-red-200",
};

const RISK_BAR: Record<OrganRiskLevel, string> = {
  Minimal: "bg-emerald-600",
  Irritation: "bg-amber-500",
  "Elevated Strain": "bg-orange-600",
  "High Chronic Risk": "bg-rose-600",
  "Severe Damage": "bg-red-700",
};

function closestHorizon(days: number): ExposureHorizon | null {
  for (const key of Object.keys(HORIZON_META) as ExposureHorizon[]) {
    if (Math.abs(HORIZON_META[key].daysEquivalent - days) < 0.5) return key;
  }
  return null;
}

export function BodyImpactLab({
  currentPm25,
  activity,
  onActivityChange,
  maskType,
  onMaskTypeChange,
}: BodyImpactLabProps) {
  // Single source of truth: elapsedDays (1 day -> 1825 days = 5 Years)
  const [elapsedDays, setElapsedDays] = useState<number>(365);
  const [dailyHours, setDailyHours] = useState<number>(6);
  const [selectedOrgan, setSelectedOrgan] = useState<OrganId>("deep_lungs");

  const report = useMemo(
    () =>
      calculateCumulativeHealthImpact({
        pm25UgM3: currentPm25,
        elapsedDays,
        dailyHours,
        activity,
        maskType,
      }),
    [currentPm25, elapsedDays, dailyHours, activity, maskType]
  );

  const organMap = useMemo(() => {
    const map = new Map<OrganId, (typeof report.organs)[number]>();
    for (const o of report.organs) map.set(o.id, o);
    return map;
  }, [report]);

  const activeOrgan = organMap.get(selectedOrgan) ?? report.organs[0];
  const activeHorizon = closestHorizon(elapsedDays);

  return (
    <section
      aria-labelledby="body-impact-heading"
      className="rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="body-impact-heading" className="text-base font-bold text-slate-900 dark:text-[#F3F6FA]">
            &ldquo;If I Keep Breathing This Air&rdquo; — Cumulative Body-Impact Simulator
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            Watch real NIH 3D lung &amp; heart tissue degrade over time and see how N95/HEPA reverses cumulative strain.
          </p>
        </div>

        {/* Horizon Pills with Spring Sliding Indicator */}
        <div
          role="group"
          aria-label="Exposure duration horizon"
          className="relative inline-flex flex-wrap rounded-lg border border-[#E4E4E0] bg-[#F6F6F2] p-0.5 dark:border-[#212936] dark:bg-[#090C10]"
        >
          {(Object.keys(HORIZON_META) as ExposureHorizon[]).map((key) => {
            const active = activeHorizon === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setElapsedDays(HORIZON_META[key].daysEquivalent)}
                aria-pressed={active}
                className={`relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none ${
                  active
                    ? "text-white dark:text-slate-950"
                    : "text-slate-700 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F3F6FA]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="horizon-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-md bg-slate-900 dark:bg-[#F3F6FA]"
                  />
                )}
                {HORIZON_META[key].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls Row */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-3.5 dark:border-[#212936] dark:bg-[#090C10] sm:grid-cols-3">
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="daily-hours-slider" className="text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
              Daily Exposure
            </label>
            <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
              {dailyHours} hrs/day
            </span>
          </div>
          <input
            id="daily-hours-slider"
            type="range"
            min={1}
            max={24}
            step={1}
            value={dailyHours}
            onChange={(e) => setDailyHours(Number(e.target.value))}
            className="mt-2 w-full accent-slate-900 dark:accent-sky-400"
          />
        </div>

        <div>
          <label htmlFor="impact-activity" className="block text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
            Activity Intensity
          </label>
          <select
            id="impact-activity"
            value={activity}
            onChange={(e) => onActivityChange(e.target.value as ActivityType)}
            className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-[#212936] dark:bg-[#11161E] dark:text-[#F3F6FA]"
          >
            {Object.entries(ACTIVITY_VENTILATION_M3_PER_MIN).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="impact-mask" className="block text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
            Protection
          </label>
          <select
            id="impact-mask"
            value={maskType}
            onChange={(e) => onMaskTypeChange(e.target.value as MaskType)}
            className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-[#212936] dark:bg-[#11161E] dark:text-[#F3F6FA]"
          >
            {Object.entries(MASK_FILTRATION_FACTOR).map(([key, item]) => (
              <option key={key} value={key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Key Cumulative Metrics */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4E4E0] p-3 dark:border-[#212936] dark:bg-[#090C10]/60">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-slate-500 dark:text-[#94A3B8]">
            <Cigarette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cigarette Equiv.</span>
          </div>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#F3F6FA]">
            <AnimatedNumber value={report.cigarettesPerDay} decimals={2} />{" "}
            <span className="text-xs font-normal text-slate-600 dark:text-[#94A3B8]">/day</span>
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-[#94A3B8]">
            <AnimatedNumber value={report.totalEquivalentCigarettes} decimals={1} /> total over{" "}
            {formatElapsedDaysLabel(elapsedDays)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E4E0] p-3 dark:border-[#212936] dark:bg-[#090C10]/60">
          <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-[#94A3B8]">
            Cumulative PM2.5 Mass
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#F3F6FA]">
            <AnimatedNumber value={report.cumulativeInhaledMg} decimals={2} />{" "}
            <span className="text-xs font-normal text-slate-600 dark:text-[#94A3B8]">mg</span>
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-[#94A3B8]">
            Unprotected: {report.unprotectedCumulativeMg} mg
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E4E0] p-3 dark:border-[#212936] dark:bg-[#090C10]/60">
          <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-[#94A3B8]">
            Lung Health Index
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#F3F6FA]">
            <AnimatedNumber value={report.lungHealthPct} />%{" "}
            <span className="text-xs font-normal text-slate-600 dark:text-[#94A3B8]">
              ({report.whoAnnualMultiple}× WHO)
            </span>
          </p>
          <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-[#94A3B8]">
            Effective PM2.5: {report.effectivePm25} µg/m³
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-700/50 dark:bg-emerald-950/35">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-emerald-900 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Protection Reversal</span>
          </div>
          <p className="mt-1 text-xl font-bold text-emerald-950 dark:text-emerald-200">
            <AnimatedNumber value={report.protectionReversalPct} />%{" "}
            <span className="text-xs font-normal text-emerald-800 dark:text-emerald-400">
              dose cut
            </span>
          </p>
          <p className="text-[11px] text-emerald-900 dark:text-emerald-300/90">
            {maskType === "none" ? "Select N95 or HEPA to cut load" : "Active filtration reducing organ strain"}
          </p>
        </div>
      </div>

      {/* Interactive 3D Anatomical Viewer + Escalating Clinical Organ Panel */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <InteractiveBody3D
            pm25UgM3={currentPm25}
            effectivePm25={report.effectivePm25}
            elapsedDays={elapsedDays}
            onElapsedDaysChange={setElapsedDays}
            activity={activity}
            maskType={maskType}
            organs={report.organs}
            lungHealthPct={report.lungHealthPct}
            selectedOrgan={selectedOrgan}
            onSelectOrgan={setSelectedOrgan}
          />
        </div>

        <div className="space-y-2.5 lg:col-span-6">
          {/* Cumulative Conditions Triggered Counter */}
          <div className="flex items-center justify-between rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] px-3.5 py-2 dark:border-[#212936] dark:bg-[#090C10]">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
              <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>Cumulative Conditions Triggered</span>
            </span>
            <span className="font-mono-tabular rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white dark:bg-rose-500/20 dark:text-rose-300">
              {report.totalConditionsTriggered} Active Risk{report.totalConditionsTriggered === 1 ? "" : "s"}
            </span>
          </div>

          {report.organs.map((organ) => {
            const isSelected = organ.id === selectedOrgan;
            return (
              <motion.button
                key={organ.id}
                type="button"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setSelectedOrgan(organ.id)}
                aria-pressed={isSelected}
                className={`w-full rounded-xl border p-3 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-sky-400 ${
                  isSelected
                    ? "border-slate-900 bg-[#F6F6F2] dark:border-sky-400 dark:bg-[#090C10]"
                    : "border-[#E4E4E0] bg-white hover:bg-[#F6F6F2] dark:border-[#212936] dark:bg-[#11161E] dark:hover:bg-[#1A222E]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
                    {organ.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
                      {organ.score}% strain
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_BADGE[organ.riskLevel]}`}
                    >
                      {organ.riskLevel}
                    </span>
                  </div>
                </div>

                {/* Animated Organ Strain Bar */}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#212936]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${RISK_BAR[organ.riskLevel]}`}
                    style={{ width: `${Math.max(3, organ.score)}%` }}
                  />
                </div>

                {/* Dynamically Unlocked Symptoms / Clinical Problems */}
                <ul className="mt-2 space-y-1 text-[11px] text-slate-700 dark:text-[#94A3B8]">
                  {organ.activeConditions.map((cond, idx) => (
                    <li key={cond} className="flex items-start gap-1.5">
                      <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                        {idx === 0 ? "•" : "+"}
                      </span>
                      <span>{cond}</span>
                    </li>
                  ))}
                </ul>
              </motion.button>
            );
          })}

          <div className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-3 text-xs text-slate-700 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#94A3B8]">
            <strong className="text-slate-900 dark:text-[#F3F6FA]">
              Focused System ({activeOrgan.name}):
            </strong>{" "}
            {activeOrgan.effectSummary}
          </div>
        </div>
      </div>

      <p className="mt-4 text-[11px] text-slate-500 dark:text-[#64748B]">{report.disclaimer}</p>
    </section>
  );
}
