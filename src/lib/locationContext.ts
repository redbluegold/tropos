import type { LocationContext } from "./schemas";

interface RegionalProfile {
  regionId: string;
  resolvedName: string;
  corridorLabel: string;
  landUseTags: string[];
  nearbyFeatures: string[];
  regionalSummary: string;
  isIndianIndustrialOrUrban: boolean;
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

const REGIONAL_PROFILES: RegionalProfile[] = [
  {
    regionId: "taloja_midc",
    resolvedName: "Taloja MIDC, Panvel, Navi Mumbai",
    corridorLabel: "Industrial Belt • Near MIDC Taloja",
    landUseTags: ["industrial", "quarry", "highway"],
    nearbyFeatures: [
      "MIDC Taloja Chemical & Pharmaceutical Zone (~1,000 units)",
      "Kharghar–Taloja Quarry & Stone-Crushing Belt",
      "NH-48 / Sion–Panvel Freight Corridor",
    ],
    regionalSummary:
      "Taloja sits inside a dense MIDC chemical and manufacturing belt flanked by stone quarries and freight highways; dry-season evening thermal inversions frequently trap SO2, NO2, and fine PM2.5 near residential sectors.",
    isIndianIndustrialOrUrban: true,
    latMin: 18.98,
    latMax: 19.16,
    lonMin: 73.03,
    lonMax: 73.20,
  },
  {
    regionId: "mumbai_chembur",
    resolvedName: "Chembur / Trombay, Mumbai",
    corridorLabel: "Refinery & Coastal Port Corridor",
    landUseTags: ["industrial", "power_plant", "highway"],
    nearbyFeatures: [
      "Trombay Thermal & Refinery Industrial Corridor",
      "Eastern Express Highway Freight Arterial",
      "Mumbai Port & Coastal Sea-Breeze Boundary",
    ],
    regionalSummary:
      "Chembur and eastern Mumbai combine refinery/power emissions with heavy arterial traffic; sea-breeze reversals often recirculate particulate plumes inland.",
    isIndianIndustrialOrUrban: true,
    latMin: 18.92,
    latMax: 19.24,
    lonMin: 72.78,
    lonMax: 73.029,
  },
  {
    regionId: "pune_pcmc",
    resolvedName: "Pimpri-Chinchwad / Pune Belt",
    corridorLabel: "Automotive & Engineering Corridor",
    landUseTags: ["industrial", "highway"],
    nearbyFeatures: [
      "MIDC Bhosari & Chakan Manufacturing Clusters",
      "Mumbai–Pune Expressway / NH-48",
    ],
    regionalSummary:
      "Pimpri-Chinchwad experiences combined vehicular NO2 and manufacturing/construction particulate loads, amplified during calm winter mornings.",
    isIndianIndustrialOrUrban: true,
    latMin: 18.45,
    latMax: 18.78,
    lonMin: 73.68,
    lonMax: 73.98,
  },
  {
    regionId: "delhi_ncr",
    resolvedName: "Delhi NCR Basin",
    corridorLabel: "Indo-Gangetic Urban & Industrial Basin",
    landUseTags: ["urban", "industrial", "highway"],
    nearbyFeatures: [
      "Ring Road & NH-44 Heavy Freight Corridors",
      "Okhla / Bawana / Ghaziabad Industrial Clusters",
      "Indo-Gangetic Plain Winter Inversion Trap",
    ],
    regionalSummary:
      "Delhi NCR lies in a landlocked Indo-Gangetic basin where winter boundary-layer inversions trap vehicular exhaust, construction dust, and regional biomass smoke.",
    isIndianIndustrialOrUrban: true,
    latMin: 28.35,
    latMax: 28.88,
    lonMin: 76.85,
    lonMax: 77.55,
  },
  {
    regionId: "london_ulez",
    resolvedName: "Greater London, UK",
    corridorLabel: "ULEZ Urban Traffic & River Basin",
    landUseTags: ["urban", "highway"],
    nearbyFeatures: [
      "Central London Ultra Low Emission Zone (ULEZ)",
      "Thames Valley Commuter & Rail Corridors",
    ],
    regionalSummary:
      "London air quality is dominated by urban road NO2 and brake/tire particulates, moderated by Atlantic wind dispersion and ULEZ vehicle standards.",
    isIndianIndustrialOrUrban: false,
    latMin: 51.30,
    latMax: 51.70,
    lonMin: -0.45,
    lonMax: 0.25,
  },
  {
    regionId: "tokyo_bay",
    resolvedName: "Tokyo Bay Metropolitan Area, Japan",
    corridorLabel: "Coastal Metropolis & Port Corridor",
    landUseTags: ["urban", "port", "highway"],
    nearbyFeatures: [
      "Tokyo Bay Port & Maritime Logistics",
      "Shuto Expressway Urban Network",
    ],
    regionalSummary:
      "Tokyo Bay benefits from strict diesel/industrial emission controls and coastal sea breezes, with localized NO2 along expressway corridors.",
    isIndianIndustrialOrUrban: false,
    latMin: 35.45,
    latMax: 35.85,
    lonMin: 139.45,
    lonMax: 139.95,
  },
  {
    regionId: "los_angeles_basin",
    resolvedName: "Los Angeles Basin, California",
    corridorLabel: "Photochemical Basin & Freeway Corridor",
    landUseTags: ["urban", "highway", "port"],
    nearbyFeatures: [
      "I-5 / I-10 / I-405 Freeway Freight Network",
      "San Gabriel Mountain Basin Inversion Wall",
    ],
    regionalSummary:
      "The Los Angeles basin traps sunlight-driven ozone (O3) and freeway NO2 against surrounding mountain ranges during warm, sunny afternoons.",
    isIndianIndustrialOrUrban: false,
    latMin: 33.70,
    latMax: 34.30,
    lonMin: -118.65,
    lonMax: -117.75,
  },
];

export function isCoordinatesInIndia(lat: number, lon: number): boolean {
  return lat >= 6.5 && lat <= 35.8 && lon >= 68.0 && lon <= 97.5;
}

export function getDeterministicLocationContext(lat: number, lon: number): LocationContext {
  for (const profile of REGIONAL_PROFILES) {
    if (
      lat >= profile.latMin &&
      lat <= profile.latMax &&
      lon >= profile.lonMin &&
      lon <= profile.lonMax
    ) {
      return {
        resolvedName: profile.resolvedName,
        regionId: profile.regionId,
        corridorLabel: profile.corridorLabel,
        landUseTags: profile.landUseTags,
        nearbyFeatures: profile.nearbyFeatures,
        regionalSummary: profile.regionalSummary,
        isIndianIndustrialOrUrban: profile.isIndianIndustrialOrUrban,
        source: "regional-fallback",
      };
    }
  }

  const inIndia = isCoordinatesInIndia(lat, lon);
  const absLat = Math.abs(lat);
  const corridorLabel =
    absLat < 24
      ? "Tropical Urban / Mixed Corridor"
      : absLat < 45
        ? "Temperate Urban / Regional Corridor"
        : "High-Latitude Regional Zone";

  return {
    resolvedName: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
    regionId: inIndia ? "india_general" : "global_general",
    corridorLabel,
    landUseTags: ["regional"],
    nearbyFeatures: [
      `Coordinates (${lat.toFixed(3)}, ${lon.toFixed(3)})`,
      inIndia
        ? "Regional Indian Airshed (CPCB / State PCB jurisdiction)"
        : "Local Urban & Meteorological Airshed",
    ],
    regionalSummary: inIndia
      ? "Local air quality reflects a mix of road traffic, construction dust, and regional combustion modulated by wind dispersion."
      : "Local air quality reflects regional background particulates, road traffic emissions, and prevailing wind dispersion.",
    isIndianIndustrialOrUrban: inIndia,
    source: "regional-fallback",
  };
}

export interface OverpassElement {
  tags?: Record<string, string>;
}

export function classifyOverpassElements(elements: OverpassElement[]): {
  landUseTags: string[];
  nearbyFeatures: string[];
} {
  const tagsSet = new Set<string>();
  const features: string[] = [];
  const seenNames = new Set<string>();

  for (const el of elements) {
    const t = el.tags;
    if (!t) continue;
    const name = t.name?.trim();

    if (t.landuse === "industrial" || t.man_made === "works") {
      tagsSet.add("industrial");
      const label = name ? `Industrial: ${name}` : "Nearby industrial estate / works";
      if (!seenNames.has(label) && features.length < 5) {
        seenNames.add(label);
        features.push(label);
      }
    } else if (t.landuse === "quarry" || t.landuse === "landfill") {
      tagsSet.add(t.landuse);
      const label = name
        ? `${t.landuse === "quarry" ? "Quarry" : "Landfill"}: ${name}`
        : `Nearby ${t.landuse} site`;
      if (!seenNames.has(label) && features.length < 5) {
        seenNames.add(label);
        features.push(label);
      }
    } else if (t.power === "plant") {
      tagsSet.add("power_plant");
      const label = name ? `Power plant: ${name}` : "Nearby power generation plant";
      if (!seenNames.has(label) && features.length < 5) {
        seenNames.add(label);
        features.push(label);
      }
    } else if (t.highway === "motorway" || t.highway === "trunk") {
      tagsSet.add("highway");
      const label = name ? `Highway: ${name}` : "Major arterial highway";
      if (!seenNames.has(label) && features.length < 5) {
        seenNames.add(label);
        features.push(label);
      }
    }
  }

  return {
    landUseTags: Array.from(tagsSet),
    nearbyFeatures: features,
  };
}
