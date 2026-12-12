"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { AlertOctagon, Clock, Wind } from "lucide-react";
import { useTheme } from "next-themes";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computeDispersionInsight,
  findBest3HourWindow,
  findPeakPollutionHour,
} from "@/lib/dispersion";
import type { HourlyPoint } from "@/lib/schemas";

interface PredictSectionProps {
  hourly: HourlyPoint[];
  current: HourlyPoint;
}

type ChartMetric = "us_aqi" | "pm2_5" | "gases";

function formatHourLabel(iso: string, mounted: boolean): string {
  if (!mounted) {
    return iso.length >= 16 ? `${iso.slice(11, 16)} UTC` : iso;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function toFiniteNumber(val: number): number {
  return Number.isFinite(val) ? val : 0;
}

export function PredictSection({ hourly, current }: PredictSectionProps) {
  const [metric, setMetric] = useState<ChartMetric>("us_aqi");
  const { resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const isDark = mounted ? resolvedTheme === "dark" : true;

  const bestWindow = useMemo(() => findBest3HourWindow(hourly), [hourly]);
  const peakHour = useMemo(() => findPeakPollutionHour(hourly), [hourly]);
  const dispersion = useMemo(() => computeDispersionInsight(current), [current]);

  const chartData = useMemo(
    () =>
      hourly
        .slice(0, 48)
        .filter((p) => p && typeof p.time === "string")
        .map((p) => ({
          timeLabel: formatHourLabel(p.time, mounted),
          us_aqi: Math.round(toFiniteNumber(p.us_aqi)),
          pm2_5: Number(toFiniteNumber(p.pm2_5).toFixed(1)),
          nitrogen_dioxide: Number(toFiniteNumber(p.nitrogen_dioxide).toFixed(1)),
          ozone: Number(toFiniteNumber(p.ozone).toFixed(1)),
        })),
    [hourly, mounted]
  );

  const gridStroke = isDark ? "#212936" : "#e2e8f0";
  const tickColor = isDark ? "#94a3b8" : "#334155";
  const axisStroke = isDark ? "#334155" : "#cbd5e1";

  return (
    <section
      aria-labelledby="predict-heading"
      className="rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="predict-heading" className="text-base font-bold text-slate-900 dark:text-[#F3F6FA]">
            48-Hour Forecast &amp; Atmospheric Dispersion
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            Plan outdoor time around upcoming pollution peaks and wind-clearing windows.
          </p>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Forecast chart metric">
          {(
            [
              { id: "us_aqi", label: "US AQI" },
              { id: "pm2_5", label: "PM2.5" },
              { id: "gases", label: "NO₂ & O₃" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMetric(tab.id)}
              aria-pressed={metric === tab.id}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-sky-400 ${
                metric === tab.id
                  ? "bg-slate-900 text-white dark:bg-[#F3F6FA] dark:text-slate-950"
                  : "border border-[#E4E4E0] bg-[#F6F6F2] text-slate-700 hover:bg-slate-200 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#94A3B8]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 h-[300px] w-full min-w-0">
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={chartData} margin={{ top: 12, right: 16, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis
              dataKey="timeLabel"
              tick={{ fontSize: 11, fill: tickColor }}
              minTickGap={24}
              stroke={axisStroke}
            />
            <YAxis
              domain={[0, "auto"]}
              width={44}
              tick={{ fontSize: 11, fill: tickColor }}
              stroke={axisStroke}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? "#11161E" : "#ffffff",
                borderColor: isDark ? "#212936" : "#cbd5e1",
                color: isDark ? "#F3F6FA" : "#0f172a",
                borderRadius: "0.75rem",
                fontSize: "12px",
              }}
            />
            {metric === "us_aqi" ? (
              <ReferenceLine y={50} stroke="#16a34a" strokeDasharray="4 4" ifOverflow="extendDomain" />
            ) : null}
            {metric === "us_aqi" ? (
              <ReferenceLine y={100} stroke="#d97706" strokeDasharray="4 4" ifOverflow="extendDomain" />
            ) : null}
            {metric === "us_aqi" ? (
              <ReferenceLine y={150} stroke="#dc2626" strokeDasharray="4 4" ifOverflow="extendDomain" />
            ) : null}
            {metric === "us_aqi" ? (
              <Area
                type="monotone"
                dataKey="us_aqi"
                name="US AQI"
                stroke={isDark ? "#38bdf8" : "#0f172a"}
                fill={isDark ? "#38bdf8" : "#94a3b8"}
                fillOpacity={isDark ? 0.25 : 0.35}
                strokeWidth={2.5}
                connectNulls
                isAnimationActive={false}
              />
            ) : null}

            {metric === "pm2_5" ? (
              <ReferenceLine y={15} stroke="#16a34a" strokeDasharray="4 4" ifOverflow="extendDomain" />
            ) : null}
            {metric === "pm2_5" ? (
              <ReferenceLine y={35.4} stroke="#d97706" strokeDasharray="4 4" ifOverflow="extendDomain" />
            ) : null}
            {metric === "pm2_5" ? (
              <Area
                type="monotone"
                dataKey="pm2_5"
                name="PM2.5 (µg/m³)"
                stroke="#0ea5e9"
                fill="#38bdf8"
                fillOpacity={0.28}
                strokeWidth={2.5}
                connectNulls
                isAnimationActive={false}
              />
            ) : null}

            {metric === "gases" ? (
              <Area
                type="monotone"
                dataKey="nitrogen_dioxide"
                name="NO₂ (µg/m³)"
                stroke="#f59e0b"
                fill="#fbbf24"
                fillOpacity={0.28}
                strokeWidth={2.5}
                connectNulls
                isAnimationActive={false}
              />
            ) : null}
            {metric === "gases" ? (
              <Area
                type="monotone"
                dataKey="ozone"
                name="O₃ (µg/m³)"
                stroke="#a78bfa"
                fill="#8b5cf6"
                fillOpacity={0.28}
                strokeWidth={2.5}
                connectNulls
                isAnimationActive={false}
              />
            ) : null}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <article className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>Best 3-Hour Outdoor Window</span>
          </div>
          {bestWindow ? (
            <>
              <p className="font-mono-tabular mt-2 text-base font-bold text-slate-900 dark:text-[#F3F6FA]">
                {formatHourLabel(bestWindow.startTime, mounted)} –{" "}
                {formatHourLabel(bestWindow.endTime, mounted)}
              </p>
              <p className="mt-1 text-xs text-slate-700 dark:text-[#94A3B8]">
                Avg US AQI <strong>{bestWindow.averageUsAqi}</strong> (PM2.5{" "}
                {bestWindow.averagePm25} µg/m³) in the next 24h.
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-600 dark:text-[#94A3B8]">Insufficient forecast horizon.</p>
          )}
        </article>

        <article className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-400">
            <AlertOctagon className="h-4 w-4" aria-hidden="true" />
            <span>Peak Pollution Warning</span>
          </div>
          {peakHour ? (
            <>
              <p className="font-mono-tabular mt-2 text-base font-bold text-slate-900 dark:text-[#F3F6FA]">
                {formatHourLabel(peakHour.time, mounted)} · AQI {peakHour.usAqi}
              </p>
              <p className="mt-1 text-xs text-slate-700 dark:text-[#94A3B8]">
                {peakHour.causeIndicator} (PM2.5 {peakHour.pm25} µg/m³).
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-600 dark:text-[#94A3B8]">No peak detected.</p>
          )}
        </article>

        <article className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-4 dark:border-[#212936] dark:bg-[#090C10]">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-800 dark:text-sky-400">
            <Wind className="h-4 w-4" aria-hidden="true" />
            <span>Dispersion: {dispersion.label}</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-[#94A3B8]">
            {dispersion.summary}
          </p>
        </article>
      </div>
    </section>
  );
}
