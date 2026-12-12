"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Compass, GitCompareArrows, MapPin, Moon, Search, Sun, Wind } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import type { AqiScale } from "@/lib/schemas";
import { StatusPill } from "./StatusPill";

interface GeocodeResult {
  id: number;
  name: string;
  country: string;
  admin1: string;
  latitude: number;
  longitude: number;
}

interface HeaderControlsProps {
  aqiScale: AqiScale;
  onAqiScaleChange: (scale: AqiScale) => void;
  onSelectCoordinates: (lat: number, lon: number, name: string) => void;
  onUseMyLocation: () => void;
  onOpenCompare: () => void;
  geoStatusMessage: string | null;
  dataSource: "live" | "stale-cache" | "offline-snapshot";
  aiEngine: "gemini-ai" | "deterministic-fallback";
  isLoading: boolean;
}

export function HeaderControls({
  aqiScale,
  onAqiScaleChange,
  onSelectCoordinates,
  onUseMyLocation,
  onOpenCompare,
  geoStatusMessage,
  dataSource,
  aiEngine,
  isLoading,
}: HeaderControlsProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const isDark = mounted ? resolvedTheme === "dark" : true;

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: GeocodeResult[] };
          setSuggestions(data.results ?? []);
          setShowDropdown(true);
        }
      } catch {
        // Ignore aborted or offline geocode errors
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <header className="border-b border-[#E4E4E0] bg-white transition-colors dark:border-[#212936] dark:bg-[#11161E]">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Wordmark + Mobile Status */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-sky-500/20 dark:text-sky-300 dark:ring-1 dark:ring-sky-400/30">
                <Wind className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-[#F3F6FA]">
                Tropos
              </span>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <StatusPill dataSource={dataSource} aiEngine={aiEngine} />
            </div>
          </div>

          {/* Search + Location + Compare + Scale + Theme + Status */}
          <div className="flex flex-wrap items-center gap-2">
            <div ref={containerRef} className="relative min-w-[180px] flex-1 sm:w-56 sm:flex-none">
              <label htmlFor="city-search" className="sr-only">
                Search city or region
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  id="city-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setQuery(nextVal);
                    if (nextVal.trim().length < 2) {
                      setSuggestions([]);
                      setShowDropdown(false);
                    }
                  }}
                  onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
                  placeholder="Search city or area..."
                  aria-label="Search city"
                  className="w-full rounded-lg border border-[#E4E4E0] bg-[#F6F6F2] py-1.5 pl-8 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA] dark:placeholder:text-[#64748B] dark:focus:border-sky-400"
                />
              </div>

              {showDropdown && suggestions.length > 0 && (
                <ul
                  role="listbox"
                  aria-label="City search suggestions"
                  className="absolute z-[500] mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-[#E4E4E0] bg-white py-1 shadow-lg dark:border-[#212936] dark:bg-[#11161E]"
                >
                  {suggestions.map((item) => {
                    const display = [item.name, item.admin1, item.country]
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={false}
                          onClick={() => {
                            onSelectCoordinates(item.latitude, item.longitude, display);
                            setQuery("");
                            setShowDropdown(false);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-800 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
                        >
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-[#94A3B8]" aria-hidden="true" />
                          <span className="truncate">{display}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {isSearching && (
                <span className="sr-only" aria-live="polite">
                  Searching cities...
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onUseMyLocation}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-[#F6F6F2] focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
            >
              <Compass className="h-3.5 w-3.5 text-slate-700 dark:text-[#94A3B8]" aria-hidden="true" />
              <span className="hidden sm:inline">Use My Location</span>
            </button>

            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E0] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-[#F6F6F2] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
            >
              <GitCompareArrows className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span>Compare</span>
            </button>

            {/* AQI Scale Segmented Pill with Spring Sliding Indicator */}
            <div
              className="relative inline-flex rounded-lg border border-[#E4E4E0] bg-[#F6F6F2] p-0.5 dark:border-[#212936] dark:bg-[#090C10]"
              role="group"
              aria-label="AQI scale switcher"
            >
              {(
                [
                  { id: "us_epa", label: "US" },
                  { id: "eu_eaqi", label: "EU" },
                  { id: "in_cpcb", label: "CPCB" },
                ] as const
              ).map((item) => {
                const selected = aqiScale === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onAqiScaleChange(item.id)}
                    aria-pressed={selected}
                    className={`relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none ${
                      selected
                        ? "text-white dark:text-slate-950"
                        : "text-slate-700 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F3F6FA]"
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="aqi-scale-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-md bg-slate-900 dark:bg-[#F3F6FA]"
                      />
                    )}
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Animated Sun / Moon Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E0] bg-white text-slate-800 hover:bg-[#F6F6F2] focus:outline-none focus:ring-2 focus:ring-slate-900 dark:border-[#212936] dark:bg-[#090C10] dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
            >
              {mounted ? (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={isDark ? "moon" : "sun"}
                    initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.18 }}
                    className="flex items-center justify-center"
                  >
                    {isDark ? (
                      <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    ) : (
                      <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
                    )}
                  </motion.span>
                </AnimatePresence>
              ) : (
                <span className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <div className="hidden lg:block">
              <StatusPill dataSource={dataSource} aiEngine={aiEngine} />
            </div>
          </div>
        </div>

        {geoStatusMessage && (
          <p role="status" aria-live="polite" className="mt-2 text-xs text-slate-600 dark:text-[#94A3B8]">
            {geoStatusMessage}
          </p>
        )}
      </div>
    </header>
  );
}
