import type { ReactElement } from "react";
import { cn } from "./cn";

export interface VernierTick {
  index: number;
  isMajor: boolean;
  isFilled: boolean;
  distanceOpacity: number;
}

export interface VernierGaugeProps {
  value: number;
  min?: number;
  max?: number;
  totalTicks?: number;
  label: string;
  readout?: string;
  tone?: "gold" | "olive" | "navy";
  compact?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<
  NonNullable<VernierGaugeProps["tone"]>,
  {
    filled: string;
    idle: string;
    needle: string;
    text: string;
  }
> = {
  gold: {
    filled: "bg-[#a88346]",
    idle: "bg-[#cfc7b8]",
    needle: "bg-[#0f2140]",
    text: "text-[#0f2140]",
  },
  olive: {
    filled: "bg-[#7a9c59]",
    idle: "bg-[#d5d0c5]",
    needle: "bg-[#4f6d34]",
    text: "text-[#4f6d34]",
  },
  navy: {
    filled: "bg-[#0f2140]",
    idle: "bg-[#c8cfd9]",
    needle: "bg-[#a88346]",
    text: "text-[#0f2140]",
  },
};

/** Computes graduated vernier tick states (5th-tick major cadence + soft edge taper). */
export function buildVernierTicks(totalTicks: number, activeRatio: number): VernierTick[] {
  const count = Math.max(5, Math.floor(Number.isFinite(totalTicks) ? totalTicks : 25));
  const clampedRatio = Math.max(0, Math.min(1, Number.isFinite(activeRatio) ? activeRatio : 0));

  return Array.from({ length: count }, (_, index) => {
    const pos = count === 1 ? 0 : index / (count - 1);
    const edgeDistance = Math.min(pos, 1 - pos);
    const edgeFactor = Math.min(1, edgeDistance / 0.16);
    const proximityBoost = Math.max(0, 1 - Math.abs(pos - clampedRatio) / 0.22) * 0.45;
    const rawOpacity = 0.22 + 0.56 * edgeFactor + proximityBoost;
    const distanceOpacity = Math.round(Math.max(0.22, Math.min(1, rawOpacity)) * 100) / 100;

    return {
      index,
      isMajor: index % 5 === 0,
      isFilled: clampedRatio > 0 && pos <= clampedRatio + 1e-9,
      distanceOpacity,
    };
  });
}

/**
 * Swiss horological / optical vernier scale meter with flat 1px hairlines,
 * 5th-tick major rhythm, soft edge taper, and stabilized tabular numerals.
 */
export function VernierGauge({
  value,
  min = 0,
  max = 100,
  totalTicks = 25,
  label,
  readout,
  tone = "gold",
  compact = false,
  className,
}: VernierGaugeProps): ReactElement {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 1;
  const clamped = Math.max(safeMin, Math.min(safeMax, Number.isFinite(value) ? value : safeMin));
  const ratio = (clamped - safeMin) / (safeMax - safeMin);
  const ticks = buildVernierTicks(totalTicks, ratio);
  const needlePercent = Math.max(1, Math.min(99, Math.round(ratio * 1000) / 10));
  const palette = TONE_CLASSES[tone];

  return (
    <div className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <meter min={safeMin} max={safeMax} value={clamped} aria-label={label} className="sr-only" />
      <div
        aria-hidden="true"
        className={cn(
          "relative flex min-w-0 flex-1 items-end justify-between gap-[3px]",
          compact ? "h-4 min-w-24" : "h-5 min-w-28",
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[#dfd8ca]"
        />
        {ticks.map((tick) => (
          <span
            key={tick.index}
            aria-hidden="true"
            style={{ opacity: tick.distanceOpacity }}
            className={cn(
              "block w-px shrink-0 rounded-full transition-[background-color,opacity] duration-150 ease-out",
              tick.isMajor ? (compact ? "h-3.5" : "h-4.5") : compact ? "h-2" : "h-2.5",
              tick.isFilled ? palette.filled : palette.idle,
            )}
          />
        ))}
        <span
          aria-hidden="true"
          style={{ left: `${needlePercent}%` }}
          className={cn(
            "pointer-events-none absolute bottom-0 w-[1.5px] -translate-x-1/2 rounded-full transition-[left] duration-200 ease-out",
            compact ? "h-4" : "h-5",
            palette.needle,
          )}
        />
      </div>
      {readout ? (
        <span className={cn("shrink-0 text-xs font-semibold tabular-nums", palette.text)}>
          {readout}
        </span>
      ) : null}
    </div>
  );
}
