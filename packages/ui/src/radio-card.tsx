"use client";

import { type ReactElement, useId } from "react";
import { cn } from "./cn";

export interface RadioCardOption<T extends string = string> {
  value: T;
  title: string;
  description?: string;
  badge?: string;
}

export interface RadioCardGroupProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly RadioCardOption<T>[];
  name?: string;
  ariaLabel?: string;
  columns?: 1 | 2 | 3;
  className?: string;
}

/** Tactile accessible radio-card group backed by native radio inputs for multi-line choices. */
export function RadioCardGroup<T extends string = string>({
  value,
  onValueChange,
  options,
  name,
  ariaLabel,
  columns = 1,
  className,
}: RadioCardGroupProps<T>): ReactElement {
  const autoName = useId();
  const groupName = name ?? autoName;
  const gridCols =
    columns === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : columns === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1";

  return (
    <fieldset
      aria-label={ariaLabel}
      className={cn("grid gap-2.5 border-0 p-0 m-0", gridCols, className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "kc-pressable relative flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all focus-within:ring-2 focus-within:ring-[#dcba83] focus-within:ring-offset-1",
              selected
                ? "border-[#0f2140] bg-[#faf8f4] shadow-[0_2px_10px_rgba(15,33,64,0.08)]"
                : "border-[#e2ddd2] bg-white hover:border-[#b8ad99] hover:bg-[#fcfbf8]",
            )}
          >
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={selected}
              onChange={() => onValueChange(option.value)}
              className="sr-only"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#0f2140]">{option.title}</span>
                {option.badge ? (
                  <span className="rounded-full border border-[#dcba83]/70 bg-[#fdf8ed] px-2 py-0.5 text-xs font-semibold text-[#7c6131]">
                    {option.badge}
                  </span>
                ) : null}
              </div>
              {option.description ? (
                <p className="text-xs leading-relaxed text-slate-600">{option.description}</p>
              ) : null}
            </div>
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                selected
                  ? "border-[#0f2140] bg-[#0f2140] text-[#dcba83]"
                  : "border-[#c7bfb1] bg-white",
              )}
            >
              {selected ? (
                <svg
                  aria-hidden="true"
                  width="11"
                  height="11"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                </svg>
              ) : null}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
