"use client";

import { Cpu, Radio, Sparkles, WifiOff } from "lucide-react";

interface StatusPillProps {
  dataSource: "live" | "stale-cache" | "offline-snapshot";
  aiEngine: "gemini-ai" | "deterministic-fallback";
}

export function StatusPill({ dataSource, aiEngine }: StatusPillProps) {
  if (dataSource === "offline-snapshot") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200"
      >
        <WifiOff className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        <span>Offline Snapshot Mode</span>
      </div>
    );
  }

  if (aiEngine === "gemini-ai") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-200"
      >
        <Radio className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <span>Live + Gemini AI</span>
        <Sparkles className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 dark:border-sky-700/60 dark:bg-sky-950/50 dark:text-sky-200"
    >
      <Cpu className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
      <span>
        {dataSource === "stale-cache" ? "Cached" : "Live"} + Deterministic Engine
      </span>
    </div>
  );
}
