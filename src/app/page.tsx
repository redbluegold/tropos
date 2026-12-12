"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { assessAqi } from "@/lib/aqi";
import { DEMO_PRESETS, getDemoSnapshot } from "@/lib/demoSnapshots";
import { findBest3HourWindow } from "@/lib/dispersion";
import { getDeterministicLocationContext } from "@/lib/locationContext";
import type {
  ActivityType,
  AirQualityBundle,
  AnalyzeResponse,
  AqiScale,
  LocationContext,
  MaskType,
  PresetKey,
  UserProfile,
} from "@/lib/schemas";
import { AirDuelSection } from "@/components/AirDuelSection";
import type { WatchlistPin } from "@/components/AirQualityMap";
import { BodyImpactLab } from "@/components/BodyImpactLab";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ExposureSimulator } from "@/components/ExposureSimulator";
import { HeaderControls } from "@/components/HeaderControls";
import { HeroReadout, PollutantStrip } from "@/components/HeroTelemetry";
import { PredictSection } from "@/components/PredictSection";
import { UnderstandSection } from "@/components/UnderstandSection";

const AirQualityMap = dynamic(() => import("@/components/AirQualityMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[350px] w-full items-center justify-center rounded-2xl border border-[#E4E4E0] bg-white text-xs text-slate-500 dark:border-[#212936] dark:bg-[#11161E] dark:text-[#94A3B8] sm:h-[420px]">
      Loading interactive air quality map...
    </div>
  ),
});

type WorkspaceTab = "context" | "forecast" | "body" | "whatif" | "compare";

const WATCHLIST_STORAGE_KEY = "tropos_watchlist_v1";
const THRESHOLD_STORAGE_KEY = "tropos_alert_threshold_v1";

function formatShortHourUtc(iso: string, mounted: boolean): string {
  if (!mounted) return iso.length >= 16 ? `${iso.slice(11, 16)} UTC` : iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function HomePage() {
  const [bundle, setBundle] = useState<AirQualityBundle>(() => getDemoSnapshot("taloja_midc"));
  const [areaContext, setAreaContext] = useState<LocationContext>(() =>
    getDeterministicLocationContext(19.0715, 73.119)
  );
  const [activePreset, setActivePreset] = useState<PresetKey | null>("taloja_midc");
  const [aqiScale, setAqiScale] = useState<AqiScale>("us_epa");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("context");

  const [userProfile, setUserProfile] = useState<UserProfile>("general");
  const [activity, setActivity] = useState<ActivityType>("walking");
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [maskType, setMaskType] = useState<MaskType>("none");

  const [watchlist, setWatchlist] = useState<WatchlistPin[]>([]);
  const [alertThreshold, setAlertThreshold] = useState<number>(150);

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [isLoadingAq, setIsLoadingAq] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [geoStatusMessage, setGeoStatusMessage] = useState<string | null>(null);

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Hydrate watchlist & alert threshold from localStorage on client mount
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const rawPins = localStorage.getItem(WATCHLIST_STORAGE_KEY);
        if (rawPins) {
          const parsed = JSON.parse(rawPins) as WatchlistPin[];
          if (Array.isArray(parsed)) setWatchlist(parsed.slice(0, 6));
        }
        const rawThresh = localStorage.getItem(THRESHOLD_STORAGE_KEY);
        if (rawThresh) {
          const num = Number(rawThresh);
          if (Number.isFinite(num) && num >= 50 && num <= 300) setAlertThreshold(num);
        }
      } catch {
        // Ignore storage errors
      }
    });
  }, []);

  const loadLocationAndAirQuality = useCallback(
    async (lat: number, lon: number, name?: string, preset?: PresetKey) => {
      setIsLoadingAq(true);
      setAreaContext(getDeterministicLocationContext(lat, lon));

      try {
        const aqParams = new URLSearchParams({
          lat: String(lat),
          lon: String(lon),
        });
        if (name) aqParams.set("name", name);
        if (preset) aqParams.set("preset", preset);

        const ctxParams = new URLSearchParams({
          lat: String(lat),
          lon: String(lon),
        });

        const [aqRes, ctxRes] = await Promise.all([
          fetch(`/api/air-quality?${aqParams.toString()}`),
          fetch(`/api/location-context?${ctxParams.toString()}`),
        ]);

        if (ctxRes.ok) {
          const ctxData = (await ctxRes.json()) as LocationContext;
          setAreaContext(ctxData);
        }

        if (aqRes.ok) {
          const aqData = (await aqRes.json()) as AirQualityBundle;
          setBundle(aqData);
        }
      } catch {
        // Keep current or deterministic fallback silently
      } finally {
        setIsLoadingAq(false);
      }
    },
    []
  );

  // Initial load for default preset (Taloja MIDC, Navi Mumbai)
  useEffect(() => {
    let active = true;
    const preset = DEMO_PRESETS[0];
    const aqParams = new URLSearchParams({
      lat: String(preset.latitude),
      lon: String(preset.longitude),
      name: preset.label,
      preset: preset.key,
    });
    const ctxParams = new URLSearchParams({
      lat: String(preset.latitude),
      lon: String(preset.longitude),
    });

    Promise.all([
      fetch(`/api/air-quality?${aqParams.toString()}`),
      fetch(`/api/location-context?${ctxParams.toString()}`),
    ])
      .then(async ([aqRes, ctxRes]) => {
        if (!active) return;
        if (ctxRes.ok) {
          const ctxData = (await ctxRes.json()) as LocationContext;
          if (active) setAreaContext(ctxData);
        }
        if (aqRes.ok) {
          const aqData = (await aqRes.json()) as AirQualityBundle;
          if (active) setBundle(aqData);
        }
      })
      .catch(() => {
        // Keep bundled snapshot silently
      });

    return () => {
      active = false;
    };
  }, []);

  // Re-run analysis whenever bundle, areaContext, or personal context changes
  useEffect(() => {
    let active = true;
    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationName: areaContext?.resolvedName || bundle.location.name,
        pollutants: {
          pm2_5: bundle.current.pm2_5,
          pm10: bundle.current.pm10,
          nitrogen_dioxide: bundle.current.nitrogen_dioxide,
          ozone: bundle.current.ozone,
          sulphur_dioxide: bundle.current.sulphur_dioxide,
          carbon_monoxide: bundle.current.carbon_monoxide,
          dust: bundle.current.dust,
        },
        weather: {
          temperature_2m: bundle.current.temperature_2m,
          relative_humidity_2m: bundle.current.relative_humidity_2m,
          wind_speed_10m: bundle.current.wind_speed_10m,
          wind_direction_10m: bundle.current.wind_direction_10m,
        },
        userProfile,
        activity,
        durationMinutes,
        maskType,
        areaContext,
      }),
    })
      .then((res) => (res.ok ? (res.json() as Promise<AnalyzeResponse>) : null))
      .then((data) => {
        if (active && data) setAnalysis(data);
      })
      .catch(() => {
        // Keep previous analysis if offline
      });

    return () => {
      active = false;
    };
  }, [bundle, areaContext, userProfile, activity, durationMinutes, maskType]);

  const handleManualRefreshAnalysis = async () => {
    setIsAnalyzing(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationName: areaContext?.resolvedName || bundle.location.name,
          pollutants: {
            pm2_5: bundle.current.pm2_5,
            pm10: bundle.current.pm10,
            nitrogen_dioxide: bundle.current.nitrogen_dioxide,
            ozone: bundle.current.ozone,
            sulphur_dioxide: bundle.current.sulphur_dioxide,
            carbon_monoxide: bundle.current.carbon_monoxide,
            dust: bundle.current.dust,
          },
          weather: {
            temperature_2m: bundle.current.temperature_2m,
            relative_humidity_2m: bundle.current.relative_humidity_2m,
            wind_speed_10m: bundle.current.wind_speed_10m,
            wind_direction_10m: bundle.current.wind_direction_10m,
          },
          userProfile,
          activity,
          durationMinutes,
          maskType,
          areaContext,
        }),
      });
      if (res.ok) {
        setAnalysis((await res.json()) as AnalyzeResponse);
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectPreset = (presetKey: PresetKey) => {
    setActivePreset(presetKey);
    setGeoStatusMessage(null);
    const meta = DEMO_PRESETS.find((p) => p.key === presetKey);
    if (!meta) return;
    if (presetKey === "severe_spike") {
      setBundle(getDemoSnapshot("severe_spike", meta.label));
      setAreaContext(getDeterministicLocationContext(meta.latitude, meta.longitude));
      return;
    }
    void loadLocationAndAirQuality(meta.latitude, meta.longitude, meta.label, meta.key);
  };

  const handleSelectCoordinates = (lat: number, lon: number, name?: string) => {
    setActivePreset(null);
    setGeoStatusMessage(null);
    void loadLocationAndAirQuality(lat, lon, name);
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatusMessage("Browser geolocation is unavailable; continuing with current location.");
      return;
    }
    setGeoStatusMessage("Requesting your location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setActivePreset(null);
        setGeoStatusMessage("Loaded air quality for your current coordinates.");
        void loadLocationAndAirQuality(pos.coords.latitude, pos.coords.longitude, "My Location");
      },
      () => {
        setGeoStatusMessage(
          "Location permission declined; continuing with current city without interruption."
        );
      },
      { timeout: 6000 }
    );
  };

  const handleBookmarkPin = (customLabel: string) => {
    const newPin: WatchlistPin = {
      id: `${bundle.location.latitude.toFixed(3)},${bundle.location.longitude.toFixed(3)}`,
      label: customLabel,
      latitude: bundle.location.latitude,
      longitude: bundle.location.longitude,
    };
    setWatchlist((prev) => {
      const next = [newPin, ...prev.filter((p) => p.id !== newPin.id)].slice(0, 6);
      try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleRemoveWatchlistPin = (id: string) => {
    setWatchlist((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleAlertThresholdChange = (val: number) => {
    setAlertThreshold(val);
    try {
      localStorage.setItem(THRESHOLD_STORAGE_KEY, String(val));
    } catch {
      // ignore
    }
  };

  const currentTelemetry = bundle.current;
  const bestWindow = useMemo(() => findBest3HourWindow(bundle.hourly), [bundle.hourly]);
  const aqiAssessment = useMemo(
    () =>
      assessAqi(aqiScale, {
        us_aqi: currentTelemetry.us_aqi,
        european_aqi: currentTelemetry.european_aqi,
        pollutants: currentTelemetry,
      }),
    [aqiScale, currentTelemetry]
  );

  const currentPinId = `${bundle.location.latitude.toFixed(3)},${bundle.location.longitude.toFixed(3)}`;
  const isBookmarked = watchlist.some((p) => p.id === currentPinId);
  const bestWindowLabel = bestWindow
    ? `${formatShortHourUtc(bestWindow.startTime, mounted)} – ${formatShortHourUtc(bestWindow.endTime, mounted)} (AQI ${bestWindow.averageUsAqi})`
    : "Next 24h window";

  return (
    <div className="min-h-screen bg-[#F6F6F2] transition-colors duration-200 dark:bg-[#090C10]">
      <HeaderControls
        aqiScale={aqiScale}
        onAqiScaleChange={setAqiScale}
        onSelectCoordinates={(lat, lon, name) => handleSelectCoordinates(lat, lon, name)}
        onUseMyLocation={handleUseMyLocation}
        onOpenCompare={() => setActiveTab("compare")}
        geoStatusMessage={geoStatusMessage}
        dataSource={bundle.dataSource}
        aiEngine={analysis?.engine ?? "deterministic-fallback"}
        isLoading={isLoadingAq}
      />

      <main
        id="main-content"
        className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8"
      >
        {/* Hero Split Workspace: Interactive Map / Live Readout */}
        <section
          aria-label="Interactive air quality map and live readout"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <div className="lg:col-span-7">
            <ErrorBoundary sectionName="Interactive Map">
              <AirQualityMap
                latitude={bundle.location.latitude}
                longitude={bundle.location.longitude}
                aqiValue={aqiAssessment.value}
                locationName={areaContext?.resolvedName || bundle.location.name}
                activePreset={activePreset}
                onSelectPreset={handleSelectPreset}
                onMapClick={(lat, lon) => handleSelectCoordinates(lat, lon)}
                watchlist={watchlist}
                onSelectWatchlistPin={(pin) =>
                  handleSelectCoordinates(pin.latitude, pin.longitude, pin.label)
                }
                onRemoveWatchlistPin={handleRemoveWatchlistPin}
              />
            </ErrorBoundary>
          </div>
          <div className="lg:col-span-5">
            <ErrorBoundary sectionName="Live Atmospheric Readout">
              <HeroReadout
                current={bundle.current}
                aqiScale={aqiScale}
                locationName={bundle.location.name}
                latitude={bundle.location.latitude}
                longitude={bundle.location.longitude}
                areaContext={areaContext}
                bestWindowLabel={bestWindowLabel}
                alertThreshold={alertThreshold}
                onAlertThresholdChange={handleAlertThresholdChange}
                onBookmarkPin={handleBookmarkPin}
                isBookmarked={isBookmarked}
                onJumpToBestWindow={() => setActiveTab("forecast")}
              />
            </ErrorBoundary>
          </div>
        </section>

        {/* Horizontal 6-Pollutant Telemetry Strip */}
        <ErrorBoundary sectionName="Pollutant Strip">
          <PollutantStrip current={bundle.current} />
        </ErrorBoundary>

        {/* Interactive Workspace Tabs with Spring Sliding Indicator */}
        <section aria-label="Analysis and simulation workspace" className="space-y-4">
          <div
            role="tablist"
            aria-label="Tropos analytical workspaces"
            className="relative flex flex-wrap gap-1 rounded-xl border border-[#E4E4E0] bg-white p-1.5 dark:border-[#212936] dark:bg-[#11161E]"
          >
            {(
              [
                { id: "context", label: "Local Context & Actions" },
                { id: "forecast", label: "48-Hour Forecast" },
                { id: "body", label: "Body Impact Simulator" },
                { id: "whatif", label: "What-If & Sustainability" },
                { id: "compare", label: "Compare (Air Duel)" },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative z-10 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-sky-400 ${
                    selected
                      ? "text-white dark:text-slate-950"
                      : "text-slate-700 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F3F6FA]"
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="workspace-tab-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-lg bg-slate-900 dark:bg-[#F3F6FA]"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === "context" && (
                <ErrorBoundary sectionName="Local Context & Actions">
                  <UnderstandSection
                    userProfile={userProfile}
                    onUserProfileChange={setUserProfile}
                    analysis={analysis}
                    areaContext={areaContext}
                    isAnalyzing={isAnalyzing}
                    onRefreshAnalysis={() => void handleManualRefreshAnalysis()}
                  />
                </ErrorBoundary>
              )}

              {activeTab === "forecast" && (
                <ErrorBoundary sectionName="48-Hour Forecast">
                  <PredictSection hourly={bundle.hourly} current={bundle.current} />
                </ErrorBoundary>
              )}

              {activeTab === "body" && (
                <ErrorBoundary sectionName="Body Impact Simulator">
                  <BodyImpactLab
                    currentPm25={bundle.current.pm2_5}
                    activity={activity}
                    onActivityChange={setActivity}
                    maskType={maskType}
                    onMaskTypeChange={setMaskType}
                  />
                </ErrorBoundary>
              )}

              {activeTab === "whatif" && (
                <ErrorBoundary sectionName="What-If & Sustainability">
                  <ExposureSimulator
                    currentPm25={bundle.current.pm2_5}
                    bestWindowPm25={bestWindow?.averagePm25 ?? bundle.current.pm2_5}
                    activity={activity}
                    onActivityChange={setActivity}
                    durationMinutes={durationMinutes}
                    onDurationChange={setDurationMinutes}
                    maskType={maskType}
                    onMaskTypeChange={setMaskType}
                  />
                </ErrorBoundary>
              )}

              {activeTab === "compare" && (
                <ErrorBoundary sectionName="Air Duel Comparison">
                  <AirDuelSection
                    locationA={bundle}
                    locationALabel={areaContext?.resolvedName || bundle.location.name}
                    aqiScale={aqiScale}
                  />
                </ErrorBoundary>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </main>

      <footer className="border-t border-[#E4E4E0] bg-white py-4 transition-colors dark:border-[#212936] dark:bg-[#11161E]">
        <div className="mx-auto max-w-7xl px-4 text-center text-xs text-slate-600 dark:text-[#94A3B8] sm:px-6 lg:px-8">
          Built with <strong>Google Antigravity</strong> &bull; Powered by{" "}
          <strong>Gemini API</strong> (<code>@google/genai</code>) &bull;{" "}
          <strong>Google Fonts</strong> &amp; <strong>Google Maps</strong> Links
        </div>
      </footer>
    </div>
  );
}
