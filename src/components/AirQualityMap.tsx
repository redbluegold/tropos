"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { Bookmark, Crosshair, X } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import { DEMO_PRESETS } from "@/lib/demoSnapshots";
import type { PresetKey } from "@/lib/schemas";

export interface WatchlistPin {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
}

interface AirQualityMapProps {
  latitude: number;
  longitude: number;
  aqiValue: number;
  locationName: string;
  activePreset: PresetKey | null;
  onSelectPreset: (preset: PresetKey) => void;
  onMapClick: (lat: number, lon: number) => void;
  watchlist: WatchlistPin[];
  onSelectWatchlistPin: (pin: WatchlistPin) => void;
  onRemoveWatchlistPin: (id: string) => void;
}

const CARTO_VOYAGER = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const CARTO_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

function getPinColor(aqi: number): string {
  if (aqi <= 50) return "#15803d";
  if (aqi <= 100) return "#b45309";
  if (aqi <= 150) return "#c2410c";
  if (aqi <= 200) return "#be123c";
  if (aqi <= 300) return "#7e22ce";
  return "#991b1b";
}

function buildPinIcon(aqi: number): L.DivIcon {
  const color = getPinColor(aqi);
  return L.divIcon({
    className: "tropos-div-icon",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `
      <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
        <span class="aqi-pin-pulse" style="position:absolute;inset:4px;border-radius:9999px;background:${color};opacity:0.4;"></span>
        <span style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${color};color:#fff;font-family:var(--font-mono),monospace;font-weight:700;font-size:12px;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.38);">
          ${Math.round(aqi)}
        </span>
      </div>
    `,
  });
}

export default function AirQualityMap({
  latitude,
  longitude,
  aqiValue,
  locationName,
  activePreset,
  onSelectPreset,
  onMapClick,
  watchlist,
  onSelectWatchlistPin,
  onRemoveWatchlistPin,
}: AirQualityMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onMapClickRef = useRef(onMapClick);

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [latitude, longitude],
      zoom: 12,
      zoomControl: true,
    });

    const tileLayer = L.tileLayer(isDark ? CARTO_DARK : CARTO_VOYAGER, {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: "abcd",
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([latitude, longitude], {
      icon: buildPinIcon(aqiValue),
    }).addTo(map);
    marker.bindTooltip(locationName, { direction: "top", offset: [0, -18] });

    map.on("click", (e: L.LeafletMouseEvent) => {
      const clickedLat = Number(e.latlng.lat.toFixed(4));
      const clickedLon = Number(e.latlng.lng.toFixed(4));
      onMapClickRef.current(clickedLat, clickedLon);
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap tile layer cleanly when theme toggles without destroying map
  useEffect(() => {
    if (!tileLayerRef.current) return;
    tileLayerRef.current.setUrl(isDark ? CARTO_DARK : CARTO_VOYAGER);
  }, [isDark]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    marker.setLatLng([latitude, longitude]);
    marker.setIcon(buildPinIcon(aqiValue));
    marker.setTooltipContent(`${locationName} · AQI ${Math.round(aqiValue)}`);

    const currentCenter = map.getCenter();
    const dist = Math.hypot(currentCenter.lat - latitude, currentCenter.lng - longitude);
    if (dist > 0.002) {
      map.flyTo([latitude, longitude], dist > 1 ? 11 : map.getZoom(), {
        duration: 0.9,
      });
    }
  }, [latitude, longitude, aqiValue, locationName]);

  return (
    <div className="relative h-[350px] w-full overflow-hidden rounded-2xl border border-[#E4E4E0] bg-white dark:border-[#212936] dark:bg-[#11161E] sm:h-[420px]">
      <div
        ref={containerRef}
        aria-label="Interactive air quality map. Click anywhere to inspect coordinates."
        className="h-full w-full"
      />

      {/* Pinned Watchlist Chips (Top-Left overlay, offset from zoom controls) */}
      {watchlist.length > 0 && (
        <div
          aria-label="Pinned watchlist locations"
          className="absolute left-12 right-3 top-3 z-[400] flex flex-wrap gap-1.5 sm:right-48"
        >
          {watchlist.map((pin) => (
            <div
              key={pin.id}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-slate-900 shadow-xs dark:border-amber-500/40 dark:bg-[#11161E]/95 dark:text-[#F3F6FA]"
            >
              <button
                type="button"
                onClick={() => onSelectWatchlistPin(pin)}
                className="inline-flex items-center gap-1 hover:underline focus:outline-none"
              >
                <Bookmark className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                <span>{pin.label}</span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveWatchlistPin(pin.id)}
                aria-label={`Remove ${pin.label} from watchlist`}
                className="ml-0.5 rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:bg-white/10"
              >
                <X className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Floating Click-to-Inspect Hint */}
      <div className="pointer-events-none absolute right-3 top-3 z-[400] hidden items-center gap-1.5 rounded-full border border-[#E4E4E0] bg-white/95 px-3 py-1 text-[11px] font-medium text-slate-700 shadow-xs dark:border-[#212936] dark:bg-[#11161E]/95 dark:text-[#94A3B8] sm:inline-flex">
        <Crosshair className="h-3.5 w-3.5 text-slate-600 dark:text-sky-400" aria-hidden="true" />
        <span>Click anywhere on map</span>
      </div>

      {/* Floating Quick Preset Chips */}
      <div
        role="group"
        aria-label="Quick location presets"
        className="absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap gap-1.5"
      >
        {DEMO_PRESETS.map((preset) => {
          const isActive = activePreset === preset.key;
          const isSpike = preset.key === "severe_spike";
          return (
            <motion.button
              key={preset.key}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => onSelectPreset(preset.key)}
              aria-pressed={isActive}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-sky-400 ${
                isActive
                  ? isSpike
                    ? "bg-rose-700 text-white"
                    : "bg-slate-900 text-white dark:bg-[#F3F6FA] dark:text-slate-950"
                  : isSpike
                    ? "border border-rose-300 bg-white/95 text-rose-800 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-[#11161E]/95 dark:text-rose-300"
                    : "border border-[#E4E4E0] bg-white/95 text-slate-800 hover:bg-slate-100 dark:border-[#212936] dark:bg-[#11161E]/95 dark:text-[#F3F6FA] dark:hover:bg-[#1A222E]"
              }`}
            >
              {preset.shortLabel}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
