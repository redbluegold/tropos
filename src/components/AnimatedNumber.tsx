"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  className?: string;
}

export function AnimatedNumber({ value, decimals = 0, className }: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    if (prefersReduced) {
      prevRef.current = value;
      return;
    }

    const from = prevRef.current;
    prevRef.current = value;
    const controls = animate(from, value, {
      duration: 0.55,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });

    return () => controls.stop();
  }, [value, prefersReduced]);

  const shown = prefersReduced ? value : display;
  const formatted =
    decimals > 0 ? shown.toFixed(decimals) : Math.round(shown).toLocaleString("en-US");

  return <span className={`font-mono-tabular ${className ?? ""}`}>{formatted}</span>;
}
