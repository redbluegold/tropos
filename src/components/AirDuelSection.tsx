"use client";

import { useEffect, useMemo, useState } from "react";
import { GitCompareArrows, MapPin, Search } from "lucide-react";
import { motion } from "motion/react";
import { computeComparisonDelta } from "@/lib/compare";
import { DEMO_PRESETS, getDemoSnapshot } from "@/lib/demoSnapshots";
import type { AirQualityBundle, AqiScale, PresetKey } from "@/lib/schemas";
import { AnimatedNumber } from "./AnimatedNumber";

interface AirDuelSectionProps {
  locationA: AirQualityBundle;
  locationALabel: string;
  aqiScale: AqiScale;
}

interface GeocodeItem {
  id: number;
  name: string;
  country: string;
  admin1: string;
  latitude: number;
  longitude: number;
}

export function AirDuelSection({
  locationA,
  locationALabel,
  aqiScale,
}: AirDuelSectionProps) {
  const [bundleB, setBundleB] = useState<AirQualityBundle>(() => getDemoSnapshot("london"));
  const [selectedPresetB, setSelectedPresetB] = useState<PresetKey | null>("london");
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodeItem[]>([]);
  const [isLoadingB, setIsLoadingB] = useState(false);

  const loadCityB = async (lat: number, lon: number, name: string, preset?: PresetKey) => {
    setIsLoadingB(true);
    try {
      const params = new URLSearchParams({ lat: String(lat), lon: String(lon), name });
      if (preset) params.set("preset", preset);
      const res = await fetch(`/api/air-quality?${params.toString()}`);
      if (res.ok) {
        setBundleB((await res.json()) as AirQualityBundle);
      }
    } catch {
      if (preset) setBundleB(getDemoSnapshot(preset, name));
    } finally {
      setIsLoadingB(false);
    }
  };

  useEffect(() => {
    const trimmed = searchQ.trim();
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: GeocodeItem[] };
          setSearchResults(data.results ?? []);
        }
      } catch {
        // ignore abort
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQ]);

  const currentA = locationA.current;
  const currentB = bundleB.current;
  const delta = useMemo(
    () => computeComparisonDelta(currentA, currentB, aqiScale),
    [currentA, currentB, aqiScale]
  );

  const rows = [
    { label: "AQI Score", a: delta.aqiA, b: delta.aqiB, unit: "", max: Math.max(200, delta.aqiA, delta.aqiB) },
    { label: "PM2.5", a: delta.pm25A, b: delta.pm25B, unit: "µg/m³", max: Math.max(100, delta.pm25A, delta.pm25B) },
    { label: "NO₂", a: delta.no2A, b: delta.no2B, unit: "µg/m³", max: Math.max(80, delta.no2A, delta.no2B) },
    { label: "Ozone (O₃)", a: delta.o3A, b: delta.o3B, unit: "µg/m³", max: Math.max(120, delta.o3A, delta.o3B) },
    { label: "Wind Speed", a: delta.windA, b: delta.windB, unit: "km/h", max: Math.max(30, delta.windA, delta.windB) },
  ];

  const absCigDelta = Math.abs(delta.annualCigarettesDelta);
  const higherName = delta.annualCigarettesDelta >= 0 ? locationALabel : bundleB.location.name;
  const lowerName = delta.annualCigarettesDelta >= 0 ? bundleB.location.name : locationALabel;

  return (
    <section
      aria-labelledby="air-duel-heading"
      className="rounded-2xl border border-[#E4E4E0] bg-white p-5 dark:border-[#212936] dark:bg-[#11161E]"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="air-duel-heading"
            className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-[#F3F6FA]"
          >
            <GitCompareArrows className="h-4 w-4 text-sky-500" aria-hidden="true" />
            <span>Air Duel — Side-by-Side Location Comparison</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
            Compare your pinned location against any global city or preset.
          </p>
        </div>

        {/* Comparison Target Picker */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DEMO_PRESETS.filter((p) => p.key !== "severe_spike").map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => {
                setSelectedPresetB(preset.key);
                void loadCityB(preset.latitude, preset.longitude, preset.label, preset.key);
              }}
              aria-pressed={selectedPresetB === preset.key}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                selectedPresetB === preset.key
                  ? "bg-slate-900 text-white dark:bg-[#F3F6FA] dark:text-slate-950"
                  : "border border-[#E4E4E0] bg-[#F6F6F2] text-slate-700 hover:bg-slate-200 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#94A3B8]"
              }`}
            >
              {preset.shortLabel}
            </button>
          ))}

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQ}
              onChange={(e) => {
                setSearchQ(e.target.value);
                if (e.target.value.trim().length < 2) setSearchResults([]);
              }}
              placeholder="Compare city..."
              aria-label="Search comparison city"
              className="w-36 rounded-lg border border-[#E4E4E0] bg-[#F6F6F2] py-1 pl-7 pr-2 text-xs text-slate-900 focus:outline-none dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA]"
            />
            {searchResults.length > 0 && (
              <ul className="absolute right-0 z-30 mt-1 max-h-48 w-56 overflow-y-auto rounded-xl border border-[#E4E4E0] bg-white py-1 shadow-lg dark:border-[#212936] dark:bg-[#11161E]">
                {searchResults.map((item) => {
                  const display = [item.name, item.country].filter(Boolean).join(", ");
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPresetB(null);
                          setSearchQ("");
                          setSearchResults([]);
                          void loadCityB(item.latitude, item.longitude, display);
                        }}
                        className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs text-slate-800 hover:bg-slate-100 dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
                      >
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{display}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Annual Lung Impact Delta Callout */}
      <div className="mt-4 rounded-xl border border-amber-300/70 bg-amber-50/80 p-4 dark:border-amber-500/30 dark:bg-amber-950/30">
        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
          Annual Lung Impact Delta
        </p>
        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-[#F3F6FA]">
          {absCigDelta === 0 ? (
            <>Both locations carry roughly equal annual PM2.5 cigarette equivalence.</>
          ) : (
            <>
              Breathing <strong>{higherName}</strong> adds{" "}
              <span className="font-mono-tabular font-extrabold text-rose-700 dark:text-rose-400">
                +<AnimatedNumber value={absCigDelta} /> equivalent cigarettes/year
              </span>{" "}
              compared to <strong>{lowerName}</strong>.
            </>
          )}
        </p>
      </div>

      {/* Side-by-Side Header */}
      <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-bold">
        <div className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-3 dark:border-[#212936] dark:bg-[#090C10]">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
            Location A (Pinned)
          </span>
          <p className="mt-0.5 truncate text-sm text-slate-900 dark:text-[#F3F6FA]">
            {locationALabel}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E4E0] bg-[#F6F6F2] p-3 dark:border-[#212936] dark:bg-[#090C10]">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
            Location B {isLoadingB ? "(Loading...)" : "(Comparison)"}
          </span>
          <p className="mt-0.5 truncate text-sm text-slate-900 dark:text-[#F3F6FA]">
            {bundleB.location.name}
          </p>
        </div>
      </div>

      {/* Animated Side-by-Side Metric Bars */}
      <div className="mt-4 space-y-3">
        {rows.map((row) => {
          const pctA = Math.min(100, Math.round((row.a / row.max) * 100));
          const pctB = Math.min(100, Math.round((row.b / row.max) * 100));
          return (
            <div
              key={row.label}
              className="rounded-xl border border-[#E4E4E0] p-3 dark:border-[#212936] dark:bg-[#090C10]/60"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-[#F3F6FA]">
                <span>{row.label}</span>
                <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-[#94A3B8]">
                  A: {row.a} {row.unit} &nbsp;|&nbsp; B: {row.b} {row.unit}
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#212936]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, pctA)}%` }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                    className="h-full rounded-full bg-rose-600 dark:bg-rose-500"
                  />
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#212936]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, pctB)}%` }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                    className="h-full rounded-full bg-sky-600 dark:bg-sky-400"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
