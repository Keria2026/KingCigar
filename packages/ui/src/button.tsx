import type { ButtonHTMLAttributes, ReactElement } from "react";
import { cn } from "./cn";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
}

const VARIANT_CLASSES = {
  primary:
    "bg-[#19263f] text-white hover:bg-[#dcba83] hover:text-[#0f2140] focus-visible:ring-[#dcba83]",
  secondary:
    "border border-[#19263f] bg-white text-[#0f2140] hover:bg-[#f6f3ee] focus-visible:ring-[#19263f]",
  ghost: "text-[#0f2140] hover:bg-neutral-100 focus-visible:ring-[#19263f]",
} as const;

/** Accessible button primitive compatible with shadcn/ui conventions. */
export function Button({
  className,
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-[4px] px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
