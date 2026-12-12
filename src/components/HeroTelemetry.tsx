"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Bookmark,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  Flame,
  Info,
  MapPin,
  Share2,
  ShieldAlert,
  Skull,
  Thermometer,
  Wind,
} from "lucide-react";
import { motion } from "motion/react";
import { renderAndDownloadAirCard } from "@/lib/airCardExport";
import { assessAqi, POLLUTANT_META, type SeverityTone } from "@/lib/aqi";
import { evaluateAqiAlert } from "@/lib/compare";
import { computeDispersionInsight } from "@/lib/dispersion";
import type { AqiScale, HourlyPoint, LocationContext } from "@/lib/schemas";
import { AnimatedNumber } from "./AnimatedNumber";
import { WindHazeCanvas } from "./WindHazeCanvas";

interface HeroTelemetryProps {
  current: HourlyPoint;
  aqiScale: AqiScale;
  locationName: string;
  latitude: number;
  longitude: number;
  areaContext: LocationContext | null;
  bestWindowLabel: string;
  alertThreshold: number;
  onAlertThresholdChange: (val: number) => void;
  onBookmarkPin: (customLabel: string) => void;
  isBookmarked: boolean;
  onJumpToBestWindow: () => void;
}

const TONE_BADGE: Record<SeverityTone, string> = {
  good: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200",
  moderate: "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200",
  sensitive: "border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-700/60 dark:bg-orange-950/60 dark:text-orange-200",
  unhealthy: "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-700/60 dark:bg-rose-950/60 dark:text-rose-200",
  very_unhealthy: "border-purple-300 bg-purple-50 text-purple-950 dark:border-purple-700/60 dark:bg-purple-950/60 dark:text-purple-200",
  hazardous: "border-red-400 bg-red-100 text-red-950 dark:border-red-700/60 dark:bg-red-950/70 dark:text-red-200",
};

const TONE_BAR: Record<SeverityTone, string> = {
  good: "bg-emerald-600",
  moderate: "bg-amber-500",
  sensitive: "bg-orange-600",
  unhealthy: "bg-rose-600",
  very_unhealthy: "bg-purple-700",
  hazardous: "bg-red-700",
};

const TONE_GLOW: Record<SeverityTone, string> = {
  good: "dark:bg-[radial-gradient(circle_at_25%_25%,rgba(16,185,129,0.14),transparent_60%)]",
  moderate: "dark:bg-[radial-gradient(circle_at_25%_25%,rgba(245,158,11,0.14),transparent_60%)]",
  sensitive: "dark:bg-[radial-gradient(circle_at_25%_25%,rgba(249,115,22,0.16),transparent_60%)]",
  unhealthy: "dark:bg-[radial-gradient(circle_at_25%_25%,rgba(244,63,94,0.18),transparent_60%)]",
  very_unhealthy: "dark:bg-[radial-gradient(circle_at_25%_25%,rgba(168,85,247,0.18),transparent_60%)]",
  hazardous: "dark:bg-[radial-gradient(circle_at_25%_25%,rgba(239,68,68,0.22),transparent_60%)]",
};

function SeverityIcon({ iconKey }: { iconKey: ReturnType<typeof assessAqi>["iconKey"] }) {
  switch (iconKey) {
    case "check":
      return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
    case "info":
      return <Info className="h-4 w-4" aria-hidden="true" />;
    case "alert-triangle":
      return <AlertTriangle className="h-4 w-4" aria-hidden="true" />;
    case "shield-alert":
      return <ShieldAlert className="h-4 w-4" aria-hidden="true" />;
    case "flame":
      return <Flame className="h-4 w-4" aria-hidden="true" />;
    case "skull":
      return <Skull className="h-4 w-4" aria-hidden="true" />;
  }
}

export function HeroReadout({
  current,
  aqiScale,
  locationName,
  latitude,
  longitude,
  areaContext,
  bestWindowLabel,
  alertThreshold,
  onAlertThresholdChange,
  onBookmarkPin,
  isBookmarked,
  onJumpToBestWindow,
}: HeroTelemetryProps) {
  const [showBookmarkForm, setShowBookmarkForm] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const assessment = assessAqi(aqiScale, {
    us_aqi: current.us_aqi,
    european_aqi: current.european_aqi,
    pollutants: current,
  });
  const dispersion = computeDispersionInsight(current);
  const alertStatus = evaluateAqiAlert(assessment.value, alertThreshold);
  const barWidth = Math.min(100, Math.max(6, Math.round((assessment.value / 350) * 100)));

  const handleShareCard = async () => {
    setIsExporting(true);
    try {
      await renderAndDownloadAirCard({
        locationName: areaContext?.resolvedName || locationName,
        corridorLabel: areaContext?.corridorLabel || "Hyperlocal Airshed",
        aqiValue: assessment.value,
        scaleLabel: assessment.scaleLabel,
        category: assessment.category,
        dominantPollutant: assessment.dominantPollutant,
        pm25: current.pm2_5,
        bestWindowLabel,
        cigarettesPerDay: Number((current.pm2_5 / 22).toFixed(2)),
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <aside
      aria-label="Live atmospheric readout"
      className={`relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E] ${TONE_GLOW[assessment.tone]}`}
    >
      <WindHazeCanvas
        windSpeedKmh={current.wind_speed_10m}
        windDirectionDeg={current.wind_direction_10m}
        pm25={current.pm2_5}
      />

      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              {assessment.scaleLabel}
            </p>
            <h1 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 dark:text-[#F3F6FA]">
              {areaContext?.resolvedName || locationName}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setBookmarkLabel((areaContext?.resolvedName || locationName).split(",")[0] ?? "Saved");
                setShowBookmarkForm((prev) => !prev);
              }}
              aria-label="Bookmark this location"
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E0] bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-[#F6F6F2] dark:border-[#212936] dark:bg-[#090C10]/90 dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${isBookmarked ? "fill-amber-400 text-amber-500" : ""}`}
                aria-hidden="true"
              />
              <span>{isBookmarked ? "Pinned" : "Pin"}</span>
            </button>
          </div>
        </div>

        {showBookmarkForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onBookmarkPin(bookmarkLabel.trim() || "Saved Spot");
              setShowBookmarkForm(false);
            }}
            className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-[#F6F6F2] p-1.5 dark:border-[#212936] dark:bg-[#090C10]"
          >
            <input
              type="text"
              value={bookmarkLabel}
              onChange={(e) => setBookmarkLabel(e.target.value)}
              maxLength={24}
              placeholder="Label (e.g. Home, Gate)"
              aria-label="Custom bookmark label"
              className="min-w-0 flex-1 rounded bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none dark:bg-[#11161E] dark:text-[#F3F6FA]"
            />
            <button
              type="submit"
              className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-sky-500 dark:text-slate-950"
            >
              Save
            </button>
          </form>
        )}

        {areaContext && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-[#F6F6F2] px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:border-[#212936] dark:bg-[#090C10]/80 dark:text-[#F3F6FA]">
              <MapPin className="h-3 w-3 text-slate-600 dark:text-sky-400" aria-hidden="true" />
              <span>{areaContext.corridorLabel}</span>
            </span>
            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {latitude.toFixed(3)}, {longitude.toFixed(3)}
            </span>
          </div>
        )}

        {/* Oversized Animated Tabular AQI Display */}
        <div className="mt-3 flex flex-wrap items-baseline gap-3">
          <span className="text-5xl font-bold tracking-tight text-slate-900 dark:text-[#F3F6FA]">
            <AnimatedNumber value={assessment.value} />
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${TONE_BADGE[assessment.tone]}`}
          >
            <SeverityIcon iconKey={assessment.iconKey} />
            <span>{assessment.category}</span>
          </span>
        </div>

        {/* Single Clean Severity Bar */}
        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#212936]"
          role="progressbar"
          aria-label="AQI severity bar"
          aria-valuenow={assessment.value}
          aria-valuemin={0}
          aria-valuemax={350}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${TONE_BAR[assessment.tone]}`}
            style={{ width: `${barWidth}%` }}
          />
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-[#94A3B8]">
          {assessment.description}
        </p>

        {/* Custom AQI Alert Threshold Banner */}
        {alertStatus.triggered && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-300 bg-rose-50/95 p-2.5 text-xs text-rose-950 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                Alert: +{alertStatus.exceedance} over your {alertThreshold} limit
              </span>
              <button
                type="button"
                onClick={onJumpToBestWindow}
                className="inline-flex items-center gap-1 rounded-md bg-rose-700 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-800"
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                Find Best 3h Window
              </button>
            </div>
            <p className="mt-1 text-[11px]">{alertStatus.guidance}</p>
          </div>
        )}
      </div>

      <div className="relative z-10 mt-3 space-y-2.5 border-t border-[#E4E4E0] pt-3 dark:border-[#212936]">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600 dark:text-[#94A3B8]">Dominant / Dispersion</span>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-[#F3F6FA]">
            {assessment.dominantPollutant} · {dispersion.label}
          </span>
        </div>

        {/* Alert Threshold Slider */}
        <div className="flex items-center gap-2 text-[11px]">
          <label
            htmlFor="alert-threshold-slider"
            className="shrink-0 font-semibold text-slate-600 dark:text-[#94A3B8]"
          >
            Alert Limit:
          </label>
          <input
            id="alert-threshold-slider"
            type="range"
            min={50}
            max={300}
            step={10}
            value={alertThreshold}
            onChange={(e) => onAlertThresholdChange(Number(e.target.value))}
            className="w-full accent-slate-900 dark:accent-sky-400"
          />
          <span className="font-mono-tabular w-9 text-right font-bold text-slate-900 dark:text-[#F3F6FA]">
            {alertThreshold}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E4E4E0] bg-[#F6F6F2]/90 p-2 text-center dark:border-[#212936] dark:bg-[#090C10]/85">
          <div>
            <div className="flex items-center justify-center gap-1 text-[10px] text-slate-600 dark:text-[#94A3B8]">
              <Thermometer className="h-3 w-3" aria-hidden="true" />
              <span>Temp</span>
            </div>
            <p className="font-mono-tabular mt-0.5 text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
              {current.temperature_2m.toFixed(1)}°C
            </p>
          </div>
          <div>
            <div className="flex items-center justify-center gap-1 text-[10px] text-slate-600 dark:text-[#94A3B8]">
              <Droplets className="h-3 w-3" aria-hidden="true" />
              <span>RH</span>
            </div>
            <p className="font-mono-tabular mt-0.5 text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
              {Math.round(current.relative_humidity_2m)}%
            </p>
          </div>
          <div>
            <div className="flex items-center justify-center gap-1 text-[10px] text-slate-600 dark:text-[#94A3B8]">
              <Wind className="h-3 w-3" aria-hidden="true" />
              <span>Wind</span>
            </div>
            <p className="font-mono-tabular mt-0.5 text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
              {current.wind_speed_10m.toFixed(1)} km/h
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${locationName} in Google Maps (new tab)`}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-800 hover:bg-[#F6F6F2] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-slate-600 dark:text-sky-400" aria-hidden="true" />
            <span>Google Maps</span>
          </a>

          <button
            type="button"
            onClick={() => void handleShareCard()}
            disabled={isExporting}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isExporting ? "Exporting..." : "Share / Air Card"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

export function PollutantStrip({ current }: { current: HourlyPoint }) {
  return (
    <section aria-label="Pollutant telemetry strip">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {POLLUTANT_META.map((meta) => {
          const val = current[meta.key];
          const ratioPct = Math.min(100, Math.round((val / (meta.whoGuideline * 2)) * 100));
          const exceedsWho = val > meta.whoGuideline;

          return (
            <motion.article
              key={meta.key}
              whileHover={{ y: -2 }}
              transition={{ type: "spring", stiffness: 360, damping: 26 }}
              title={meta.plainMeaning}
              className="rounded-xl border border-[#E4E4E0] bg-white p-3 dark:border-[#212936] dark:bg-[#11161E]"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-900 dark:text-[#F3F6FA]">
                  {meta.label}
                </span>
                <span
                  className={`font-mono-tabular text-[10px] font-semibold ${
                    exceedsWho
                      ? "text-rose-700 dark:text-rose-400"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                >
                  {(val / meta.whoGuideline).toFixed(1)}× WHO
                </span>
              </div>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F3F6FA]">
                <AnimatedNumber
                  value={val}
                  decimals={meta.key === "carbon_monoxide" ? 0 : 1}
                />{" "}
                <span className="text-[10px] font-normal text-slate-500 dark:text-[#94A3B8]">
                  {meta.unit}
                </span>
              </p>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#212936]">
                <div
                  className={`h-full rounded-full ${exceedsWho ? "bg-rose-600" : "bg-emerald-600"}`}
                  style={{ width: `${Math.max(4, ratioPct)}%` }}
                />
              </div>
              <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-slate-600 dark:text-[#94A3B8]">
                {meta.plainMeaning}
              </p>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
