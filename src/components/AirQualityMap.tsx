"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Bookmark, Crosshair, Radio, X } from "lucide-react";
import { motion } from "motion/react";
import { DEMO_PRESETS } from "@/lib/demoSnapshots";
import type { GroundStationDetail, GroundStationSummary } from "@/lib/openaq";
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

const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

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

function buildStationIcon(): L.DivIcon {
  return L.divIcon({
    className: "tropos-sensor-icon",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:#0d9488;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></span>`,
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
  const markerRef = useRef<L.Marker | null>(null);
  const sensorLayerRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);

  const [showSensors, setShowSensors] = useState(true);
  const [sensorCount, setSensorCount] = useState(0);
  const [sensorMode, setSensorMode] = useState<"live" | "unconfigured" | "unavailable">("live");
  const [selectedStation, setSelectedStation] = useState<GroundStationDetail | null>(null);
  const [loadingStation, setLoadingStation] = useState(false);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  const fetchViewportSensors = async (map: L.Map, enabled: boolean) => {
    const layer = sensorLayerRef.current;
    if (!layer) return;
    if (!enabled) {
      layer.clearLayers();
      setSensorCount(0);
      return;
    }

    const b = map.getBounds();
    const params = new URLSearchParams({
      minLon: b.getWest().toFixed(4),
      minLat: b.getSouth().toFixed(4),
      maxLon: b.getEast().toFixed(4),
      maxLat: b.getNorth().toFixed(4),
    });

    try {
      const res = await fetch(`/api/ground-sensors?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        mode: "live" | "unconfigured" | "unavailable";
        stations?: GroundStationSummary[];
      };
      setSensorMode(data.mode);
      layer.clearLayers();
      const stations = data.stations ?? [];
      setSensorCount(stations.length);

      for (const st of stations) {
        const m = L.marker([st.latitude, st.longitude], {
          icon: buildStationIcon(),
        });
        m.bindTooltip(`${st.name} (${st.provider})`, { direction: "top", offset: [0, -8] });
        m.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          setLoadingStation(true);
          fetch(`/api/ground-sensors?stationId=${st.id}`)
            .then((r) => (r.ok ? (r.json() as Promise<{ detail?: GroundStationDetail | null }>) : null))
            .then((d) => {
              if (d?.detail) setSelectedStation(d.detail);
            })
            .catch(() => {
              // ignore
            })
            .finally(() => setLoadingStation(false));
        });
        layer.addLayer(m);
      }
    } catch {
      // ignore offline sensor fetch
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [latitude, longitude],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer(OSM_TILES, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const sensorLayer = L.layerGroup().addTo(map);
    sensorLayerRef.current = sensorLayer;

    const marker = L.marker([latitude, longitude], {
      icon: buildPinIcon(aqiValue),
    }).addTo(map);
    marker.bindTooltip(locationName, { direction: "top", offset: [0, -18] });

    map.on("click", (e: L.LeafletMouseEvent) => {
      setSelectedStation(null);
      const clickedLat = Number(e.latlng.lat.toFixed(4));
      const clickedLon = Number(e.latlng.lng.toFixed(4));
      onMapClickRef.current(clickedLat, clickedLon);
    });

    let moveTimer: ReturnType<typeof setTimeout> | null = null;
    map.on("moveend", () => {
      if (moveTimer) clearTimeout(moveTimer);
      moveTimer = setTimeout(() => {
        void fetchViewportSensors(map, showSensors);
      }, 450);
    });

    mapRef.current = map;
    markerRef.current = marker;

    void fetchViewportSensors(map, showSensors);

    return () => {
      if (moveTimer) clearTimeout(moveTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      sensorLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      void fetchViewportSensors(mapRef.current, showSensors);
    }
  }, [showSensors]);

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

      {/* Pinned Watchlist Chips */}
      {watchlist.length > 0 && (
        <div
          aria-label="Pinned watchlist locations"
          className="absolute left-12 right-3 top-3 z-[400] flex flex-wrap gap-1.5 sm:right-56"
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

      {/* Top-Right Sensor Toggle & Click Hint */}
      <div className="absolute right-3 top-3 z-[400] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowSensors((prev) => !prev)}
          aria-pressed={showSensors}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-xs transition ${
            showSensors
              ? "border-teal-500/50 bg-teal-950/90 text-teal-200"
              : "border-[#E4E4E0] bg-white/95 text-slate-700 dark:border-[#212936] dark:bg-[#11161E]/95 dark:text-[#94A3B8]"
          }`}
        >
          <Radio className="h-3 w-3" aria-hidden="true" />
          <span>
            Sensors{sensorMode === "live" && showSensors ? ` (${sensorCount})` : ""}
          </span>
        </button>

        <div className="pointer-events-none hidden items-center gap-1.5 rounded-full border border-[#E4E4E0] bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs dark:border-[#212936] dark:bg-[#11161E]/95 dark:text-[#94A3B8] sm:inline-flex">
          <Crosshair className="h-3.5 w-3.5 text-slate-600 dark:text-sky-400" aria-hidden="true" />
          <span>Click map</span>
        </div>
      </div>

      {/* Selected OpenAQ Ground Station Detail Card */}
      {(selectedStation || loadingStation) && (
        <div className="absolute bottom-14 left-3 z-[450] w-72 rounded-xl border border-[#E4E4E0] bg-white/95 p-3 text-xs shadow-lg backdrop-blur-xs dark:border-[#212936] dark:bg-[#11161E]/95 dark:text-[#F3F6FA]">
          {loadingStation && !selectedStation ? (
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Loading OpenAQ ground station...
            </p>
          ) : selectedStation ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                    OpenAQ Ground Monitor
                  </p>
                  <p className="font-bold text-slate-900 dark:text-[#F3F6FA]">
                    {selectedStation.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                    {selectedStation.provider}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStation(null)}
                  aria-label="Close station details"
                  className="rounded p-0.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {selectedStation.readings.length > 0 && (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {selectedStation.readings.slice(0, 4).map((r) => (
                    <div
                      key={r.parameter}
                      className="rounded border border-[#E4E4E0] bg-[#F6F6F2] px-2 py-1 dark:border-[#212936] dark:bg-[#090C10]"
                    >
                      <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                        {r.parameter}
                      </span>
                      <p className="font-mono-tabular text-xs font-bold">
                        {r.value} {r.units}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {selectedStation.pm25BaselineMean !== null && (
                <p className="mt-2 text-[11px] text-slate-700 dark:text-[#94A3B8]">
                  {selectedStation.baselineDaysCount}d PM2.5 avg:{" "}
                  <strong className="font-mono-tabular">
                    {selectedStation.pm25BaselineMean} µg/m³
                  </strong>
                  {selectedStation.pm25AnomalyPct !== null && (
                    <span
                      className={`ml-1.5 font-mono-tabular font-bold ${
                        selectedStation.pm25AnomalyPct > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      ({selectedStation.pm25AnomalyPct > 0 ? "+" : ""}
                      {selectedStation.pm25AnomalyPct}% vs avg)
                    </span>
                  )}
                </p>
              )}
            </>
          ) : null}
        </div>
      )}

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
