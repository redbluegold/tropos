import { computeUsEpaFromPm25 } from "./aqi";
import { ACTIVITY_VENTILATION_M3_PER_MIN, MASK_FILTRATION_FACTOR } from "./exposure";
import type { AnalyzeRequest, AnalyzeResponse } from "./schemas";

const PROFILE_LABELS: Record<AnalyzeRequest["userProfile"], string> = {
  general: "general adults",
  asthma_respiratory: "people with asthma or respiratory sensitivities",
  outdoor_athlete: "high-exertion outdoor athletes",
  elderly_child: "older adults and children",
};

export function runDeterministicAnalysis(input: AnalyzeRequest): AnalyzeResponse {
  const {
    locationName,
    pollutants,
    weather,
    userProfile,
    activity,
    durationMinutes,
    maskType,
    areaContext,
  } = input;
  const estAqi = computeUsEpaFromPm25(pollutants.pm2_5);
  const profileLabel = PROFILE_LABELS[userProfile];
  const activityLabel = ACTIVITY_VENTILATION_M3_PER_MIN[activity].label.toLowerCase();
  const maskLabel = MASK_FILTRATION_FACTOR[maskType].label;

  const factors: AnalyzeResponse["likely_contributing_factors"] = [];

  if (areaContext?.landUseTags.includes("industrial") || pollutants.sulphur_dioxide >= 20) {
    factors.push({
      factor: `Industrial & chemical corridor emissions (${areaContext?.corridorLabel ?? "local works"})`,
      confidence: pollutants.sulphur_dioxide >= 25 || areaContext?.landUseTags.includes("industrial") ? "high" : "medium",
      evidence: `SO2 at ${pollutants.sulphur_dioxide.toFixed(1)} µg/m³ and ${areaContext?.nearbyFeatures[0] ?? "industrial land use"} point to stationary stack & process emissions.`,
    });
  }

  if (pollutants.nitrogen_dioxide >= 40 || pollutants.carbon_monoxide >= 700) {
    factors.push({
      factor: "Vehicular traffic & heavy freight exhaust",
      confidence: pollutants.nitrogen_dioxide >= 60 ? "high" : "medium",
      evidence: `NO2 at ${pollutants.nitrogen_dioxide.toFixed(1)} µg/m³ and CO at ${Math.round(pollutants.carbon_monoxide)} µg/m³ indicate combustion emissions.`,
    });
  }

  if (
    areaContext?.landUseTags.includes("quarry") ||
    pollutants.dust >= 25 ||
    (pollutants.pm10 > pollutants.pm2_5 * 1.6 && pollutants.pm10 >= 50)
  ) {
    factors.push({
      factor: "Road dust, quarries & construction particulates",
      confidence: pollutants.pm10 >= 100 ? "high" : "medium",
      evidence: `PM10 (${pollutants.pm10.toFixed(1)} µg/m³) and dust (${pollutants.dust.toFixed(1)} µg/m³) are elevated relative to fine PM2.5.`,
    });
  }

  if (pollutants.ozone >= 90 && weather.temperature_2m >= 24) {
    factors.push({
      factor: "Photochemical ozone smog",
      confidence: pollutants.ozone >= 120 ? "high" : "medium",
      evidence: `Ozone at ${pollutants.ozone.toFixed(1)} µg/m³ combined with ${weather.temperature_2m.toFixed(1)}°C warmth accelerates ground-level O3 formation.`,
    });
  }

  if (weather.wind_speed_10m < 7) {
    factors.push({
      factor: "Low-wind atmospheric trapping",
      confidence: "high",
      evidence: `Wind speed is only ${weather.wind_speed_10m.toFixed(1)} km/h, limiting vertical dispersion near the surface.`,
    });
  }

  if (factors.length === 0) {
    factors.push({
      factor: "Background regional & urban baseline emissions",
      confidence: "medium",
      evidence: `PM2.5 is ${pollutants.pm2_5.toFixed(1)} µg/m³ with ${weather.wind_speed_10m.toFixed(1)} km/h wind providing steady dilution.`,
    });
  }

  const severityWord =
    estAqi <= 50
      ? "clean and low-risk"
      : estAqi <= 100
        ? "moderate"
        : estAqi <= 150
          ? "elevated for sensitive groups"
          : estAqi <= 200
            ? "unhealthy"
            : "severely polluted";

  const localHint = areaContext ? ` (${areaContext.corridorLabel})` : "";

  const plain_english_summary = `Air quality in ${locationName}${localHint} is currently ${severityWord} (PM2.5 ${pollutants.pm2_5.toFixed(1)} µg/m³, est. US AQI ${estAqi}) for ${profileLabel}. Planning ${durationMinutes} minutes of ${activityLabel} with ${maskLabel} will ${estAqi > 100 && maskType === "none" ? "significantly increase inhaled particle load unless mitigated" : "keep exposure manageable under current dispersion conditions"}.`;

  const health_risks: string[] = [];
  if (estAqi <= 50) {
    health_risks.push("Minimal respiratory irritation expected for most individuals.");
  } else {
    if (userProfile === "asthma_respiratory") {
      health_risks.push("Heightened risk of airway inflammation, wheezing, or bronchospasm during exertion.");
    } else if (userProfile === "outdoor_athlete") {
      health_risks.push("Deep, rapid breathing multiplies fine-particle deposition in lower airways.");
    } else if (userProfile === "elderly_child") {
      health_risks.push("Developing lungs and older cardiovascular systems face higher sensitivity to fine PM2.5.");
    } else {
      health_risks.push("Possible throat irritation, mild coughing, or fatigue during prolonged outdoor time.");
    }

    if (pollutants.ozone >= 95) {
      health_risks.push("Elevated ozone can trigger chest tightness and reduced lung function.");
    }
    if (pollutants.nitrogen_dioxide >= 45 || pollutants.sulphur_dioxide >= 20) {
      health_risks.push("Elevated NO2/SO2 increases bronchial sensitivity near arterial roads or industrial stacks.");
    }
  }

  const actionable_advice: [string, string, string] = [
    estAqi > 100 && maskType !== "n95_kn95" && maskType !== "indoor_hepa"
      ? "Upgrade to a well-fitted N95/KN95 mask or move high-exertion activity indoors."
      : `Maintain ${maskLabel} and keep ${activityLabel} to ${durationMinutes} minutes or less if symptoms appear.`,
    weather.wind_speed_10m < 7
      ? "Schedule outdoor errands during the forecasted best 3-hour window when wind dispersion improves."
      : "Avoid major arterial roads by one or two blocks to cut traffic NO2 and PM2.5 exposure.",
    userProfile === "asthma_respiratory"
      ? "Keep rescue medication accessible and run an indoor HEPA purifier after returning inside."
      : "Keep windows closed during evening inversions and monitor the 48-hour forecast before heading out.",
  ];

  const sustainability_action =
    pollutants.nitrogen_dioxide >= 40 || pollutants.carbon_monoxide >= 700
      ? "Shift short commutes to public transit, cycling, or carpooling to cut urban NO2 and CO tailpipe emissions (SDG 11 & 13)."
      : pollutants.pm10 > pollutants.pm2_5 * 1.6 || pollutants.dust >= 25
        ? "Report uncovered construction dust or open waste burning and water unpaved surfaces locally to curb coarse particulates (SDG 11)."
        : "Conserve peak-hour electricity and avoid idling engines to keep regional baseline emissions and ozone precursors low (SDG 13).";

  const isIndia = areaContext?.isIndianIndustrialOrUrban ?? false;
  const institutional_efforts = isIndia
    ? [
        "CPCB & State PCB (MPCB/DPCC) Continuous Ambient Air Quality Monitoring Stations (CAAQMS) track real-time PM2.5, SO2, and NO2 compliance.",
        "Surprise night inspections and closure notices target non-compliant Red-category chemical/industrial units venting untreated stacks.",
        "Mandatory wet-scrubbers, bag-filter retrofits, and annual Form V environmental audits enforce industrial stack limits.",
        "National Clean Air Programme (NCAP) dust-control mandates + citizen reporting via CPCB Sameer App and State PCB grievance portals.",
      ]
    : [
        "Regional air-quality agencies maintain continuous reference monitoring stations for PM2.5, NO2, and ozone alerts.",
        "Low Emission Zones (LEZ) and heavy-diesel freight restrictions reduce street-level nitrogen dioxide and soot.",
        "Industrial operating permits cap stationary SO2/particulate stack emissions with periodic compliance audits.",
        "Municipal clean-transit electrification and urban green-buffer programs lower baseline commuter exposure.",
      ];

  const personal_reduction_steps = {
    immediate_protection: [
      estAqi > 100
        ? "Wear a snug N95/KN95 mask outdoors and run an indoor HEPA purifier when AQI exceeds 100."
        : "Use the 48-hour Best 3-Hour Outdoor Window for vigorous exercise.",
      "Seal street-facing or industrial-facing windows during calm evening hours when odors and inversions peak.",
      "Prefer side streets one block away from heavy freight arterials to cut immediate NO2 inhalation.",
    ],
    community_emission_steps: [
      "Shift solo petrol/diesel trips to metro, bus, carpool, or EV/cycling to cut urban NO2 and CO2.",
      isIndia
        ? "Log illegal industrial venting, chemical odors, or open waste burning with geotagged photos on the CPCB Sameer App / MPCB portal."
        : "Report illegal open burning or excessive commercial idling to your municipal environmental hotline.",
      "Support neighborhood tree-canopy buffers and dust-suppression drives near schools and residential blocks.",
    ],
  };

  const reasoning_trace = `Evaluated PM2.5 (${pollutants.pm2_5.toFixed(1)} µg/m³ -> US AQI ${estAqi}), SO2 (${pollutants.sulphur_dioxide.toFixed(1)} µg/m³), NO2 (${pollutants.nitrogen_dioxide.toFixed(1)} µg/m³), O3 (${pollutants.ozone.toFixed(1)} µg/m³), and wind (${weather.wind_speed_10m.toFixed(1)} km/h)${areaContext ? ` in ${areaContext.corridorLabel}` : ""} against ${userProfile} sensitivity and ${activity} ventilation rate.`;

  return {
    engine: "deterministic-fallback",
    plain_english_summary,
    likely_contributing_factors: factors.slice(0, 4),
    health_risks: health_risks.slice(0, 4),
    actionable_advice,
    sustainability_action,
    institutional_efforts,
    personal_reduction_steps,
    reasoning_trace,
  };
}
