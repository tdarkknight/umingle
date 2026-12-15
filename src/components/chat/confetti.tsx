"use client";
import { useMemo } from "react";

const COLORS = ["#8b5cf6", "#3b82f6", "#fbbf24", "#22c55e", "#ec4899"];

/** One-shot confetti burst (the "Confetti Burst" cosmetic). Pure CSS; respects reduced motion. */
export function ConfettiBurst({ seed }: { seed: number }) {
  const pieces = useMemo(() => {
    // Deterministic pseudo-random spread (render must stay pure).
    const r = (i: number, k: number) => {
      const v = Math.sin((seed + 1) * 12.9898 + i * 78.233 + k * 37.719) * 43758.5453;
      return v - Math.floor(v);
    };
    return Array.from({ length: 36 }, (_, i) => ({
      left: `${r(i, 1) * 100}%`,
      dx: `${(r(i, 2) - 0.5) * 30}vw`,
      delay: `${r(i, 3) * 0.4}s`,
      color: COLORS[i % COLORS.length],
    }));
  }, [seed]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{ left: p.left, background: p.color, animationDelay: p.delay, ["--dx" as string]: p.dx } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
