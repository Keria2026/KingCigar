"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import type { ReactElement } from "react";
import { cn } from "./cn";

const EMPTY_SENTINEL = "__kc_empty__";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  tone?: "light" | "dark";
  size?: "sm" | "md";
  className?: string;
}

/** Accessible Radix-based dropdown select replacing raw browser <select> elements across Storefront and Admin. */
export function Select<T extends string = string>({
  value,
  onValueChange,
  options,
  placeholder,
  ariaLabel,
  id,
  name,
  disabled = false,
  tone = "light",
  size = "md",
  className,
}: SelectProps<T>): ReactElement {
  const encodedValue = value === "" ? EMPTY_SENTINEL : value;

  return (
    <SelectPrimitive.Root
      value={encodedValue}
      onValueChange={(next) => {
        onValueChange((next === EMPTY_SENTINEL ? "" : next) as T);
      }}
      name={name}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "inline-flex cursor-pointer items-center justify-between gap-2 rounded-lg font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#dcba83] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "min-h-8 px-2.5 text-xs" : "min-h-10 px-3 text-sm",
          tone === "dark"
            ? "border border-white/15 bg-white/10 text-white hover:bg-white/15 hover:text-[#dcba83]"
            : "border border-[#d9d2c5] bg-white text-[#0f2140] shadow-[0_1px_2px_rgba(15,33,64,0.04)] hover:border-[#0f2140]/40",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} className="truncate" />
        <SelectPrimitive.Icon asChild>
          <svg
            aria-hidden="true"
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="shrink-0 opacity-75"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-[100] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-[#d9d2c5] bg-white p-1 text-[#0f2140] shadow-[0_16px_36px_rgba(15,33,64,0.16)]"
        >
          <SelectPrimitive.Viewport className="p-0.5">
            {options.map((option) => {
              const itemValue = option.value === "" ? EMPTY_SENTINEL : option.value;
              return (
                <SelectPrimitive.Item
                  key={itemValue}
                  value={itemValue}
                  disabled={option.disabled}
                  className="relative flex min-h-9 cursor-pointer select-none items-center justify-between gap-3 rounded-md py-1.5 pl-3 pr-8 text-sm font-medium text-[#0f2140] outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-[#f6f3ee] data-[state=checked]:bg-[#0f2140] data-[state=checked]:text-[#dcba83]"
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute right-2.5 inline-flex items-center">
                    <svg
                      aria-hidden="true"
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                    </svg>
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              );
            })}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
