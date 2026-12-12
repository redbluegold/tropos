"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";

interface WindHazeCanvasProps {
  windSpeedKmh: number;
  windDirectionDeg: number;
  pm25: number;
}

export function WindHazeCanvas({
  windSpeedKmh,
  windDirectionDeg,
  pm25,
}: WindHazeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prefersReduced = useReducedMotion();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReduced) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const width = (canvas.width = canvas.offsetWidth || 420);
    const height = (canvas.height = canvas.offsetHeight || 260);

    const count = Math.min(75, Math.max(18, Math.round(16 + (pm25 / 150) * 55)));
    const angleRad = ((windDirectionDeg - 90) * Math.PI) / 180;
    const speed = Math.min(2.8, Math.max(0.35, windSpeedKmh / 10));
    const vx = Math.cos(angleRad) * speed;
    const vy = Math.sin(angleRad) * speed;

    const particles = Array.from({ length: count }, (_, i) => ({
      x: ((i * 53) % width),
      y: ((i * 97) % height),
      r: pm25 > 100 ? 1.4 + (i % 3) * 0.7 : 1.0 + (i % 2) * 0.6,
      alpha: 0.16 + (i % 5) * 0.06,
    }));

    const colorRgb =
      pm25 > 120
        ? isDark
          ? "245, 158, 11"
          : "180, 83, 9"
        : pm25 > 45
          ? isDark
            ? "251, 191, 36"
            : "148, 163, 184"
          : isDark
            ? "148, 163, 184"
            : "100, 116, 139";

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x = (p.x + vx + width) % width;
        p.y = (p.y + vy + height) % height;
        ctx.fillStyle = `rgba(${colorRgb}, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [windSpeedKmh, windDirectionDeg, pm25, prefersReduced, isDark]);

  if (prefersReduced) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
    />
  );
}
