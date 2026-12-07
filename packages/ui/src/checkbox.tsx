"use client";

import type { InputHTMLAttributes, ReactElement, ReactNode } from "react";
import { cn } from "./cn";

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  label?: ReactNode;
  description?: string;
  onCheckedChange?: (checked: boolean) => void;
}

/** Accessible shadcn-style checkbox backed by a real <input type="checkbox"> for both controlled state and native FormData. */
export function Checkbox({
  label,
  description,
  className,
  onCheckedChange,
  disabled,
  ...props
}: CheckboxProps): ReactElement {
  return (
    <label
      className={cn(
        "group inline-flex min-h-9 cursor-pointer select-none items-center gap-2.5 text-sm text-[#0f2140]",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <span className="relative inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center">
        <input
          type="checkbox"
          disabled={disabled}
          onChange={(event) => onCheckedChange?.(event.target.checked)}
          className="peer sr-only"
          {...props}
        />
        <span
          aria-hidden="true"
          className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border border-[#bdb4a4] bg-white shadow-[0_1px_2px_rgba(15,33,64,0.06)] transition-all group-hover:border-[#0f2140] peer-checked:border-[#0f2140] peer-checked:bg-[#0f2140] peer-focus-visible:ring-2 peer-focus-visible:ring-[#dcba83] peer-focus-visible:ring-offset-2"
        />
        <svg
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="#dcba83"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none absolute scale-75 opacity-0 transition-all duration-150 peer-checked:scale-100 peer-checked:opacity-100"
        >
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
        </svg>
      </span>
      {label || description ? (
        <span className="flex flex-col leading-snug">
          {label ? <span className="font-medium text-[#0f2140]">{label}</span> : null}
          {description ? <span className="text-xs text-slate-600">{description}</span> : null}
        </span>
      ) : null}
    </label>
  );
}
