import type { ReactElement } from "react";

/** Renders Mister Cigar's classic 5-dot strength meter (`● ● ● ● ○`) cleanly without raw text hacks. */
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
    <span
      role="img"
      className="inline-flex items-center gap-1"
      aria-label={`${label ?? "Strength"} ${clamped} / 5`}
    >
      {[1, 2, 3, 4, 5].map((dot) => (
        <span
          key={dot}
          aria-hidden="true"
          className={`h-2 w-2 rounded-full border ${
            dot <= clamped ? "border-[#0f2140] bg-[#0f2140]" : "border-[#bfb7a8] bg-transparent"
          }`}
        />
      ))}
    </span>
  );
}
