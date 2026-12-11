import { GlassButton } from "@repo/liquid-glass";
import type { ButtonHTMLAttributes, ReactElement } from "react";
import { cn } from "./cn";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

const VARIANT_CLASSES = {
  primary:
    "bg-[#19263f] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(15,33,64,0.18)] hover:bg-[#dcba83] hover:text-[#0f2140] active:shadow-[inset_0_1px_2px_rgba(10,23,45,0.28)] focus-visible:ring-[#dcba83]",
  secondary:
    "border border-[#d9d2c5] bg-white text-[#0f2140] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(15,33,64,0.06)] hover:border-[#0f2140]/40 hover:bg-[#f6f3ee] active:shadow-[inset_0_1px_2px_rgba(15,33,64,0.1)] focus-visible:ring-[#19263f]",
  ghost: "text-[#0f2140] hover:bg-[#f2efe8] hover:text-[#0a172d] focus-visible:ring-[#19263f]",
  danger:
    "border border-rose-200 bg-rose-50 text-[#9f1239] shadow-[0_1px_2px_rgba(159,18,57,0.08)] hover:border-rose-300 hover:bg-rose-100 focus-visible:ring-rose-500",
} as const;

const SIZE_CLASSES = {
  sm: "min-h-8 px-3 py-1.5 text-xs gap-1.5",
  md: "min-h-10 px-4 py-2 text-sm gap-2",
  lg: "min-h-11 px-5 py-2.5 text-sm gap-2",
} as const;

/** Shared treatment for button controls and links that represent actions. */
export function buttonClassName(
  variant: NonNullable<ButtonProps["variant"]>,
  size: NonNullable<ButtonProps["size"]>,
  className?: string,
) {
  return cn(
    "kc-pressable inline-flex cursor-pointer items-center justify-center rounded-lg font-semibold leading-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

/** Accessible tactile button primitive aligned with shadcn/ui and Dinggao craft standards. */
export function Button({
  className,
  variant = "primary",
  size = "md",
  type = "button",
  children,
  ...props
}: ButtonProps): ReactElement {
  return (
    <GlassButton
      asChild
      material="tinted"
      size={size}
      tempo="quick"
      className={cn(
        "rounded-lg font-semibold disabled:opacity-50",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      <button type={type} {...props}>
        {children}
      </button>
    </GlassButton>
  );
}
