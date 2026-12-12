"use client";

import { useMemo, useState } from "react";
import { Activity, Globe2, ShieldCheck, Sliders } from "lucide-react";
import {
  ACTIVITY_VENTILATION_M3_PER_MIN,
  compareExposureScenarios,
  MASK_FILTRATION_FACTOR,
  simulateWhatIfScenario,
} from "@/lib/exposure";
import type { ActivityType, MaskType } from "@/lib/schemas";
import { AnimatedNumber } from "./AnimatedNumber";

interface ExposureSimulatorProps {
  currentPm25: number;
  bestWindowPm25: number;
  activity: ActivityType;
  onActivityChange: (activity: ActivityType) => void;
  durationMinutes: number;
  onDurationChange: (minutes: number) => void;
  maskType: MaskType;
  onMaskTypeChange: (mask: MaskType) => void;
}

export function ExposureSimulator({
  currentPm25,
  bestWindowPm25,
  activity,
  onActivityChange,
  durationMinutes,
  onDurationChange,
  maskType,
  onMaskTypeChange,
}: ExposureSimulatorProps) {
  const [trafficReductionPct, setTrafficReductionPct] = useState(25);
  const [windBoostKmh, setWindBoostKmh] = useState(8);
  const [simMask, setSimMask] = useState<MaskType>("n95_kn95");

  const doseComparison = useMemo(
    () =>
      compareExposureScenarios({
        currentPm25,
        bestWindowPm25,
        activity,
        durationMinutes,
        maskType,
      }),
    [currentPm25, bestWindowPm25, activity, durationMinutes, maskType]
  );

  const whatIf = useMemo(
    () =>
      simulateWhatIfScenario({
        baselinePm25: currentPm25,
        trafficReductionPct,
        windBoostKmh,
        activity,
        durationMinutes,
        baselineMask: maskType,
        simulatedMask: simMask,
      }),
    [currentPm25, trafficReductionPct, windBoostKmh, activity, durationMinutes, maskType, simMask]
  );

  return (
    <section
      aria-labelledby="exposure-heading"
      className="rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E]"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="exposure-heading" className="text-base font-bold text-slate-900 dark:text-[#F3F6FA]">
            Personal Dose Planner &amp; Community Sustainability Simulator
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            Estimate single-outing inhaled PM2.5 (µg) and model city-wide traffic &amp; CO₂ reductions.
          </p>
        </div>
        <span className="font-mono-tabular inline-flex items-center gap-1 rounded-md border border-[#E4E4E0] bg-[#F6F6F2] px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#94A3B8]">
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          Ventilation: {ACTIVITY_VENTILATION_M3_PER_MIN[activity].rateM3PerMin} m³/min
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Personal Exposure Planner */}
        <div className="space-y-4 rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F3F6FA]">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Smart Activity Planner</span>
          </h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="activity-select" className="block text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
                Planned Activity
              </label>
              <select
                id="activity-select"
                value={activity}
                onChange={(e) => onActivityChange(e.target.value as ActivityType)}
                className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-[#212936] dark:bg-[#11161E] dark:text-[#F3F6FA]"
              >
                {Object.entries(ACTIVITY_VENTILATION_M3_PER_MIN).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mask-select" className="block text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
                Protection / Filtration
              </label>
              <select
                id="mask-select"
                value={maskType}
                onChange={(e) => onMaskTypeChange(e.target.value as MaskType)}
                className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-[#212936] dark:bg-[#11161E] dark:text-[#F3F6FA]"
              >
                {Object.entries(MASK_FILTRATION_FACTOR).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="duration-slider" className="text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
                Duration
              </label>
              <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
                {durationMinutes} minutes
              </span>
            </div>
            <input
              id="duration-slider"
              type="range"
              min={15}
              max={120}
              step={5}
              value={durationMinutes}
              onChange={(e) => onDurationChange(Number(e.target.value))}
              className="mt-1.5 w-full accent-slate-900 dark:accent-sky-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-[#E4E4E0] bg-white p-3 dark:border-[#212936] dark:bg-[#11161E]">
              <p className="text-[11px] font-semibold uppercase text-slate-600 dark:text-[#94A3B8]">
                Go Out Right Now
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-[#F3F6FA]">
                <AnimatedNumber value={doseComparison.nowDoseUg} decimals={2} />{" "}
                <span className="text-xs font-medium">µg PM2.5</span>
              </p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-700/50 dark:bg-emerald-950/35">
              <p className="text-[11px] font-semibold uppercase text-emerald-900 dark:text-emerald-300">
                Wait for Best 3h Window
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-950 dark:text-emerald-200">
                <AnimatedNumber value={doseComparison.bestWindowDoseUg} decimals={2} />{" "}
                <span className="text-xs font-medium">µg PM2.5</span>
              </p>
              <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
                {doseComparison.timingReductionPct}% lower dose
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[#E4E4E0] bg-white p-3 text-xs text-slate-700 dark:border-[#212936] dark:bg-[#11161E] dark:text-[#94A3B8]">
            Switching to an <strong>N95 / KN95</strong> right now cuts your inhaled dose to{" "}
            <strong>{doseComparison.n95NowDoseUg} µg</strong> ({doseComparison.maskReductionPct}%
            reduction). Combining N95 + Best Window drops it to{" "}
            <strong>{doseComparison.combinedBestAndN95DoseUg} µg</strong> (
            {doseComparison.combinedReductionPct}% total reduction).
          </div>
        </div>

        {/* Right: What-If Simulator */}
        <div className="space-y-4 rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F3F6FA]">
            <Sliders className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <span>Interactive &ldquo;What-If&rdquo; Pollution &amp; Protection Simulator</span>
          </h3>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="traffic-slider" className="text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
                  Local Traffic Reduction
                </label>
                <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
                  {trafficReductionPct}%
                </span>
              </div>
              <input
                id="traffic-slider"
                type="range"
                min={0}
                max={60}
                step={5}
                value={trafficReductionPct}
                onChange={(e) => setTrafficReductionPct(Number(e.target.value))}
                className="mt-1 w-full accent-slate-900 dark:accent-sky-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="wind-slider" className="text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
                  Wind Dispersion Boost
                </label>
                <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
                  +{windBoostKmh} km/h
                </span>
              </div>
              <input
                id="wind-slider"
                type="range"
                min={0}
                max={25}
                step={1}
                value={windBoostKmh}
                onChange={(e) => setWindBoostKmh(Number(e.target.value))}
                className="mt-1 w-full accent-slate-900 dark:accent-sky-400"
              />
            </div>

            <div>
              <label htmlFor="sim-mask-select" className="block text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
                Simulated Protection Upgrade
              </label>
              <select
                id="sim-mask-select"
                value={simMask}
                onChange={(e) => setSimMask(e.target.value as MaskType)}
                className="mt-1 w-full rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-[#212936] dark:bg-[#11161E] dark:text-[#F3F6FA]"
              >
                {Object.entries(MASK_FILTRATION_FACTOR).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-[#E4E4E0] bg-white p-3 dark:border-[#212936] dark:bg-[#11161E]">
              <p className="text-[11px] font-semibold uppercase text-slate-600 dark:text-[#94A3B8]">Baseline</p>
              <p className="font-mono-tabular mt-1 text-sm font-bold text-slate-900 dark:text-[#F3F6FA]">
                PM2.5 {whatIf.baselinePm25} µg/m³ · AQI {whatIf.baselineUsAqi}
              </p>
              <p className="font-mono-tabular mt-0.5 text-xs text-slate-600 dark:text-[#94A3B8]">
                Dose: {whatIf.baselineDoseUg} µg
              </p>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 dark:border-sky-700/50 dark:bg-sky-950/35">
              <p className="text-[11px] font-semibold uppercase text-sky-900 dark:text-sky-300">Simulated</p>
              <p className="font-mono-tabular mt-1 text-sm font-bold text-sky-950 dark:text-sky-200">
                PM2.5 {whatIf.projectedPm25} µg/m³ · AQI {whatIf.projectedUsAqi}
              </p>
              <p className="font-mono-tabular mt-0.5 text-xs font-semibold text-sky-900 dark:text-sky-300">
                Dose: <AnimatedNumber value={whatIf.projectedDoseUg} decimals={2} /> µg (
                {whatIf.doseReductionPct}% cut)
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-700/50 dark:bg-emerald-950/35">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950 dark:text-emerald-200">
              <Globe2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>Community Sustainability Impact</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-emerald-900 dark:text-emerald-300">
              At <strong>{trafficReductionPct}%</strong> traffic shift (per 1,000 commuters moving
              from petrol cars to transit, cycling, or EVs):{" "}
              <strong>
                <AnimatedNumber value={whatIf.dailyCo2AvoidedKg} /> kg CO₂/day avoided
              </strong>
              .
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-emerald-900 dark:border-emerald-700/60 dark:bg-[#11161E] dark:text-emerald-300">
                SDG 3: Good Health
              </span>
              <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-emerald-900 dark:border-emerald-700/60 dark:bg-[#11161E] dark:text-emerald-300">
                SDG 11: Sustainable Cities
              </span>
              <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-emerald-900 dark:border-emerald-700/60 dark:bg-[#11161E] dark:text-emerald-300">
                SDG 13: Climate Action
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-4 text-[11px] text-slate-500 dark:text-[#64748B]">
        Disclaimer: Inhaled dose values are modeled estimates for educational activity planning based on average respiratory ventilation rates and are not medical advice.
      </p>
    </section>
  );
}
