"use client";

import { useState } from "react";
import {
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Cpu,
  HeartPulse,
  MapPin,
  Sparkles,
  Square,
  UserCheck,
} from "lucide-react";
import type { AnalyzeResponse, LocationContext, UserProfile } from "@/lib/schemas";

interface UnderstandSectionProps {
  userProfile: UserProfile;
  onUserProfileChange: (profile: UserProfile) => void;
  analysis: AnalyzeResponse | null;
  areaContext: LocationContext | null;
  isAnalyzing: boolean;
  onRefreshAnalysis: () => void;
}

const PROFILE_OPTIONS: Array<{ value: UserProfile; label: string }> = [
  { value: "general", label: "General Adult" },
  { value: "asthma_respiratory", label: "Asthma / Respiratory" },
  { value: "outdoor_athlete", label: "Outdoor Athlete" },
  { value: "elderly_child", label: "Older Adult / Child" },
];

export function UnderstandSection({
  userProfile,
  onUserProfileChange,
  analysis,
  areaContext,
  isAnalyzing,
  onRefreshAnalysis,
}: UnderstandSectionProps) {
  const [showTrace, setShowTrace] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  const toggleStep = (key: string) => {
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-5">
      {/* Hyperlocal Land-Use Context Panel */}
      {areaContext && (
        <div className="rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-slate-700 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F3F6FA]">
                Why Is Pollution Like This Here? — {areaContext.resolvedName}
              </h2>
            </div>
            <span className="rounded-md border border-[#E4E4E0] bg-[#F6F6F2] px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#94A3B8]">
              {areaContext.source === "live-osm" ? "OpenStreetMap Land-Use" : "Regional Airshed Profile"}
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-[#94A3B8]">
            {areaContext.regionalSummary}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {areaContext.nearbyFeatures.map((feat) => (
              <span
                key={feat}
                className="rounded-md border border-[#E4E4E0] bg-[#F6F6F2] px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA]"
              >
                {feat}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* AI / Deterministic Source & Health Breakdown */}
      <div className="rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-[#F3F6FA]">
              Source Attribution &amp; Health Intelligence
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
              Tailored risk breakdown combining local land-use, pollutant ratios, and your sensitivity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="profile-select" className="text-xs font-semibold text-slate-700 dark:text-[#94A3B8]">
              Profile:
            </label>
            <select
              id="profile-select"
              value={userProfile}
              onChange={(e) => onUserProfileChange(e.target.value as UserProfile)}
              className="rounded-lg border border-[#E4E4E0] bg-[#F6F6F2] px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA]"
            >
              {PROFILE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onRefreshAnalysis}
              disabled={isAnalyzing}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {isAnalyzing ? "Analyzing..." : "Re-analyze"}
            </button>
          </div>
        </div>

        {!analysis ? (
          <div className="mt-4 animate-pulse space-y-3">
            <div className="h-4 w-3/4 rounded bg-slate-200" />
            <div className="h-4 w-1/2 rounded bg-slate-200" />
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <div className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
              <div className="mb-1.5 flex items-center gap-2">
                {analysis.engine === "gemini-ai" ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Gemini AI
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800 dark:bg-[#212936] dark:text-[#F3F6FA]">
                    <Cpu className="h-3 w-3" aria-hidden="true" />
                    Deterministic Rule Engine
                  </span>
                )}
              </div>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-[#F3F6FA]">
                {analysis.plain_english_summary}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E4E4E0] p-4 dark:border-[#212936] dark:bg-[#090C10]/60">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#94A3B8]">
                  Likely Contributing Factors
                </h3>
                <ul className="mt-3 space-y-3">
                  {analysis.likely_contributing_factors.map((item, idx) => (
                    <li key={`${item.factor}-${idx}`} className="text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-[#F3F6FA]">{item.factor}</span>
                        <span className="font-mono-tabular rounded bg-[#F6F6F2] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700 dark:bg-[#212936] dark:text-[#94A3B8]">
                          {item.confidence}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-600 dark:text-[#94A3B8]">{item.evidence}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#E4E4E0] p-4 dark:border-[#212936] dark:bg-[#090C10]/60">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#94A3B8]">
                  <HeartPulse className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <span>Short-Term Health Risks</span>
                </h3>
                <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-slate-700 dark:text-[#94A3B8]">
                  {analysis.health_risks.map((risk, idx) => (
                    <li key={idx}>{risk}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Dual Action Hub: What's Being Done vs. What I Can Do */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-[#F3F6FA]">
                  <Building2 className="h-4 w-4 text-slate-700 dark:text-sky-400" aria-hidden="true" />
                  <span>Steps Being Taken (Institutional &amp; City)</span>
                </h3>
                <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-[#94A3B8]">
                  {analysis.institutional_efforts.map((effort, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono-tabular mt-0.5 text-[11px] font-bold text-slate-500 dark:text-[#64748B]">
                        0{idx + 1}
                      </span>
                      <span>{effort}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#E4E4E0] bg-white p-4 dark:border-[#212936] dark:bg-[#090C10]/60">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-[#F3F6FA]">
                  <UserCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Steps I Can Take (Personal Checklist)</span>
                </h3>

                <div className="mt-3 space-y-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                      Immediate Self-Protection
                    </p>
                    <ul className="mt-1.5 space-y-1.5">
                      {analysis.personal_reduction_steps.immediate_protection.map((step, idx) => {
                        const k = `imm-${idx}`;
                        const checked = Boolean(checkedSteps[k]);
                        return (
                          <li key={k}>
                            <button
                              type="button"
                              onClick={() => toggleStep(k)}
                              aria-pressed={checked}
                              className="flex w-full items-start gap-2 rounded-lg p-1.5 text-left text-xs text-slate-800 hover:bg-[#F6F6F2] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
                            >
                              {checked ? (
                                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              ) : (
                                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-[#64748B]" aria-hidden="true" />
                              )}
                              <span className={checked ? "line-through text-slate-500 dark:text-[#64748B]" : ""}>
                                {step}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                      Community &amp; Emission Reduction
                    </p>
                    <ul className="mt-1.5 space-y-1.5">
                      {analysis.personal_reduction_steps.community_emission_steps.map(
                        (step, idx) => {
                          const k = `comm-${idx}`;
                          const checked = Boolean(checkedSteps[k]);
                          return (
                            <li key={k}>
                              <button
                                type="button"
                                onClick={() => toggleStep(k)}
                                aria-pressed={checked}
                                className="flex w-full items-start gap-2 rounded-lg p-1.5 text-left text-xs text-slate-800 hover:bg-[#F6F6F2] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
                              >
                                {checked ? (
                                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                ) : (
                                  <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-[#64748B]" aria-hidden="true" />
                                )}
                                <span className={checked ? "line-through text-slate-500 dark:text-[#64748B]" : ""}>
                                  {step}
                                </span>
                              </button>
                            </li>
                          );
                        }
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowTrace((prev) => !prev)}
                aria-expanded={showTrace}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 focus:outline-none focus:underline dark:text-[#94A3B8] dark:hover:text-[#F3F6FA]"
              >
                {showTrace ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Why this analysis?</span>
              </button>
              {showTrace && (
                <p className="mt-2 rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-3 text-xs leading-relaxed text-slate-700 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#94A3B8]">
                  {analysis.reasoning_trace}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
