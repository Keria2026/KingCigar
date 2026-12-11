"use client";

import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from "@repo/liquid-glass";
import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectList,
  Select as SelectRoot,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { type ReactElement, useCallback, useState } from "react";
import { cn } from "./cn";

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string | number = string> {
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  options: readonly SelectOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  tone?: "light" | "dark";
  size?: "sm" | "md";
  className?: string;
}

/** A form-compatible glass select. Keep its popup in the trigger's native dialog when present. */
export function Select<T extends string | number = string>({
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder,
  ariaLabel,
  id,
  name,
  disabled,
  required,
  tone = "light",
  size = "md",
  className,
}: SelectProps<T>): ReactElement {
  const popup = useGlassPopup({ matchWidth: true, tempo: "quick" });
  const [container, setContainer] = useState<HTMLDialogElement | null>(null);
  const locateTrigger = useCallback((node: HTMLButtonElement | null) => {
    setContainer(node?.closest("dialog") ?? null);
  }, []);
  return (
    <SelectRoot<T>
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next);
      }}
      placeholder={placeholder}
      name={name}
      required={required}
      disabled={disabled || options.length === 0}
      container={container ?? undefined}
    >
      <SelectTrigger
        id={id}
        ref={locateTrigger}
        aria-label={ariaLabel}
        data-glass-host=""
        className={cn(
          "inline-flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border text-left font-medium focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "min-h-8 px-2.5 text-xs" : "min-h-10 px-3.5 text-sm",
          tone === "dark"
            ? "border-white/25 bg-[#19263f] text-white"
            : "border-[#d5cec1] bg-white text-[#0f2140] hover:border-[#a49986]",
          className,
        )}
      >
        <GlassPopupAnchor popup={popup} />
        <SelectValue className="min-w-0 truncate" />
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="shrink-0 opacity-75"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </SelectTrigger>
      <SelectContent
        data-glass-popup=""
        data-glass-skip=""
        align="start"
        collisionPadding={8}
        className="z-[100] max-w-[calc(100vw-1rem)] rounded-2xl border border-[#dbd6cb] bg-white p-1.5 text-sm text-[#0f2140] shadow-lg outline-none"
      >
        <GlassPopupSurface popup={popup} />
        <SelectList
          aria-label={ariaLabel}
          className="max-h-[min(18rem,50dvh)] overflow-y-auto overscroll-contain rounded-xl outline-none"
        >
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              label={option.label}
              disabled={option.disabled}
              className="flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-1.5 outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[highlighted]:bg-[#e9edf2] data-[selected]:font-semibold"
            >
              {option.label}
              <SelectItemIndicator aria-hidden="true">✓</SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </SelectRoot>
  );
}
