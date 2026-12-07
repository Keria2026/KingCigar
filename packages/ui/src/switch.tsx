"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import { type ReactElement, type ReactNode, useId } from "react";
import { cn } from "./cn";

export interface SwitchProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  name?: string;
  value?: string;
  disabled?: boolean;
  label?: ReactNode;
  description?: string;
  ariaLabel?: string;
  className?: string;
}

/** Accessible Radix Switch replacing ad-hoc CSS toggles across Admin and Storefront. */
export function Switch({
  checked,
  defaultChecked,
  onCheckedChange,
  name,
  value = "on",
  disabled = false,
  label,
  description,
  ariaLabel,
  className,
}: SwitchProps): ReactElement {
  const id = useId();

  const control = (
    <SwitchPrimitive.Root
      id={id}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      name={name}
      value={value}
      disabled={disabled}
      aria-label={!label ? ariaLabel : undefined}
      className={cn(
        "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-[#d6cfc2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dcba83] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[#0f2140]",
        !label && className,
      )}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block h-5 w-5 translate-x-0 rounded-full bg-white shadow-[0_1px_3px_rgba(15,33,64,0.28)] transition-transform duration-150 data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );

  if (!label && !description) {
    return control;
  }

  return (
    <div className={cn("inline-flex min-h-9 items-center gap-3", className)}>
      {control}
      <label
        htmlFor={id}
        className={cn(
          "flex cursor-pointer select-none flex-col leading-snug",
          disabled && "cursor-not-allowed opacity-50",
        )}
      >
        {label ? <span className="text-sm font-medium text-[#0f2140]">{label}</span> : null}
        {description ? <span className="text-xs text-slate-600">{description}</span> : null}
      </label>
    </div>
  );
}
