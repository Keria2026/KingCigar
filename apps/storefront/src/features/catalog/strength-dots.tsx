import { VernierGauge } from "@repo/ui";
import type { ReactElement } from "react";

/** Renders cigar strength via a Swiss precision caliper vernier scale gauge with tabular readout. */
export function StrengthDots({
  level,
  label,
}: {
  level: number;
  label?: string;
}): ReactElement | null {
  if (level <= 0) {
    return null;
  }
  const clamped = Math.max(0, Math.min(5, Math.round(level)));
  return (
    <VernierGauge
      value={clamped}
      min={0}
      max={5}
      totalTicks={20}
      label={`${label ?? "Strength"} ${clamped} / 5`}
      tone="gold"
      compact
    />
  );
}
