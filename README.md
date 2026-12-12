# Tropos

Hyperlocal air quality intelligence: click anywhere on an interactive map to inspect live multi-pollutant data, nearby industrial/traffic land-use context, dual institutional & personal action steps, 48-hour dispersion forecasts, and cumulative organ health impact.

## Live Demo & Repository

- **Live Demo:** `[INSERT DEPLOYED URL HERE]`
- **Repository:** `[INSERT REPOSITORY URL HERE]`

## Built with Google Antigravity & Google Technologies

- **Google Antigravity:** Used for end-to-end architecture, implementation, automated verification gates, and live browser QA (documented in [GEMINI.md](./GEMINI.md)).
- **Gemini API (`@google/genai`):** Server-side structured JSON source, institutional-effort, and health intelligence in `src/app/api/analyze/route.ts` (default model `gemini-4-hydrogen`, low-cost option `gemini-3.5-flash-lite`) with strict Zod schema validation and automatic deterministic fallback.
- **Google Fonts (`next/font/google`):** `Plus Jakarta Sans` (UI) and `IBM Plex Mono` (tabular numeric telemetry) loaded via Next.js font optimization in `src/app/layout.tsx`.
- **Google Maps Coordinate Links:** Working `"Inspect Area on Google Maps"` button in the atmospheric readout opening `https://www.google.com/maps/search/?api=1&query={lat},{lon}` in a new tab.

## Sustainability Impact & Problem Alignment

Air pollution causes millions of premature deaths annually, yet raw AQI numbers rarely explain *why* pollution is elevated at a specific neighborhood or *what* both regulators and citizens can do about it. Tropos connects hyperlocal telemetry to **UN SDGs**:
- **UN SDG 3 (Good Health & Well-being):** Translates ambient PM2.5 into single-outing dose (µg) and multi-year cumulative organ strain (with WHO 5 µg/m³ annual multiples, Berkeley Earth cigarette equivalence, and N95/HEPA protection reversal).
- **UN SDG 11 (Sustainable Cities & Communities):** Resolves nearby industrial estates, quarries, and freight corridors via OpenStreetMap Overpass/Nominatim (`/api/location-context`) and surfaces institutional compliance measures alongside checkable citizen actions.
- **UN SDG 13 (Climate Action):** Quantifies daily CO₂ avoided (kg/day per 1,000 commuters shifting from petrol cars to transit, cycling, or EVs) inside the interactive `"What-If"` simulator.

## Verified Features (Monitor, Understand, Predict & Simulate)

- **Adaptive Dark Mode & Motion Telemetry:**
  - Obsidian dark theme (`#090C10` / `#11161E`) and warm alabaster light theme (`#F6F6F2`) synced across UI, Leaflet basemap tiles (`CARTO Dark Matter` ↔ `CARTO Voyager`), Recharts, and the 3D anatomical stage.
  - Spring-animated workspace tabs (`motion`), rolling `tabular-nums` counters, and a live HTML5 `<canvas>` wind-haze particle backdrop driven by `wind_speed_10m`, `wind_direction_10m`, and `pm2_5`.
- **Interactive Click-Anywhere Map, Watchlist & Air Card Export:**
  - Vanilla `leaflet` map with OpenStreetMap tiles, custom pulsing AQI `divIcon` pins, live **OpenAQ v3 ground-monitoring station layer** (`/api/ground-sensors` with 30-day rolling baseline & anomaly %), one-click presets (**`Taloja MIDC, Navi Mumbai`**, `New Delhi`, `London`, `Tokyo`, `Los Angeles`, `Simulated Severe Spike`), `localStorage` pinned watchlist bookmarks, custom AQI Alert Threshold banner, and 1-click **1200×630 PNG Air Card** download.
- **Tab 5 — Air Duel (Side-by-Side Comparison):**
  - Compare any pinned location against presets or searched cities with animated AQI/PM2.5/NO₂/O₃/Wind bars and **Annual Lung Impact Delta** (equivalent cigarettes/year).
- **Tab 1 — Local Context & Dual Action Hub (`/api/location-context` & `/api/analyze`):**
  - Explains *why* pollution is elevated at the selected coordinates using OSM Nominatim/Overpass land-use tags + regional airshed profiles.
  - Side-by-side **"Steps Being Taken (Institutional & City)"** vs. **"Steps I Can Take (Personal Checklist)"** with interactive checkable commitments and an expandable `"Why this analysis?"` reasoning trace.
- **Tab 2 — 48-Hour Forecast & Atmospheric Dispersion:**
  - Interactive Recharts timeline toggling between `US AQI`, `PM2.5`, and `NO₂ & O₃` with safety reference lines, Best 3-Hour Outdoor Window, Peak Pollution Warning, and Wind Dispersion Insight.
- **Tab 3 — 3D Cumulative Body-Impact Simulator:**
  - Interactive 360°-rotatable **Three.js WebGL Anatomical Viewer** (`InteractiveBody3D.tsx`) loading real NIH HuBMAP Human Reference Atlas `.glb` meshes (`VH_M_Body.glb`, `VH_M_Blood_Vasculature.glb`, `VH_M_Lung.glb`, `VH_M_Heart.glb`, CC BY 4.0) with a custom `onBeforeCompile` 3D world-space anthracosis ("rot") shader, arterial vascular stress animation, swirling PM2.5 particle stream with N95/HEPA filtration shield, `Watch Progression` time-lapse player (`Day 1 → 5 Years`), and synchronized escalating clinical organ cards.
  - *3D Anatomy: NIH HuBMAP Human Reference Atlas (CC BY 4.0).*
- **Tab 4 — What-If & Sustainability Simulator:**
  - Single-outing PM2.5 dose planner + traffic/wind/mask sliders calculating projected PM2.5, lung dose cut, and daily CO₂ avoided.

## System Architecture & 3-Tier Reliability

```text
Client UI (375px–1440px, Leaflet Map, 4 Workspace Tabs, Error Boundaries)
   ├── GET /api/air-quality      ──► [1] Live Open-Meteo API (Abort <=7s, max 2 retries)
   │                                  ├──► [2] 10-min Server TTL Cache + Stale-Cache Fallback
   │                                  └──► [3] Bundled 48h Offline Demo Snapshots
   ├── GET /api/location-context ──► [1] OSM Nominatim + Overpass (Abort <=5s, 15-min Cache)
   │                                  └──► [2] Deterministic Regional Airshed Context
   ├── GET /api/geocode          ──► Open-Meteo Geocoding (Zod-validated)
   ├── POST /api/analyze         ──► [1] @google/genai (gemini-4-hydrogen, JSON Schema)
   │                                  └──► [2] Deterministic Rule Engine + Institutional/Personal Hub
   └── GET /api/health           ──► { status: "ok", timestamp, aiMode, cacheEntries }
```

## Security & Compatibility Controls

- **Server-Only Secrets:** `GEMINI_API_KEY` is read strictly server-side from `.env.local` (`.env*` excluded in `.gitignore`, `.env.example` provided).
- **Input Validation & Prompt-Injection Defense:** Strict Zod schemas on all API inputs/outputs, regex-sanitized city queries, bounded coordinates, and `sanitizeLocationName` stripping non-alphanumeric characters before structured JSON serialization.
- **Rate Limiting & Headers:** In-memory sliding-window rate limiters on `/api/air-quality`, `/api/location-context`, `/api/geocode` (60/min/IP), and `/api/analyze` (20/min/IP), plus `CSP` (allowing CARTO/OSM map tiles), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` in `next.config.ts`.
- **Compatibility & Accessibility:** Responsive from `375px` mobile to `1440px` desktop with zero horizontal overflow, keyboard-navigable controls, ARIA labels, and paired color + icon + text severity badges.

## Local Setup & Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment (optional for Gemini AI; deterministic fallback works without a key):**
   ```bash
   cp .env.example .env.local
   ```
3. **Run development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. For production deployment on **Vercel** or **Firebase App Hosting**, set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL=gemini-4-hydrogen`) as server environment variables.

## Automated Test Coverage

Run the full test suite with:

```bash
npm test
```

- **8 test files, 22 passing tests** covering:
  - `tests/compare.test.ts`: Air Duel comparison delta and personal AQI alert threshold evaluation.
  - `tests/aqi.test.ts`: US EPA, European EAQI, and Indian CPCB AQI calculations & category boundaries.
  - `tests/dispersion.test.ts`: Best 3-hour window, peak pollution hour, and wind/humidity dispersion rules.
  - `tests/exposure.test.ts`: PM2.5 lung dose math, mask/timing reductions, What-If simulator, and CO₂ sustainability impact.
  - `tests/healthImpact.test.ts`: Cigarette equivalence, cumulative PM2.5 mass, organ risk tiers across `24h`–`5y`, and N95 protection reversal.
  - `tests/locationContext.test.ts`: Taloja MIDC industrial corridor detection, Overpass OSM tag classification, and coordinate validation.
  - `tests/analyze-route.test.ts`: Zod validation, prompt-injection sanitization, institutional/personal action arrays, and deterministic fallback.
  - `tests/health-route.test.ts`: `/api/health` contract verification.
