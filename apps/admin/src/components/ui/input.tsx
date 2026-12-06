import { cn } from "@repo/ui";
import type { InputHTMLAttributes, ReactElement } from "react";

export const ADMIN_INPUT_CLASS = "ops-input w-full";

/** Styled text input aligned with admin navy focus rings. */
export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>): ReactElement {
  return <input className={cn(ADMIN_INPUT_CLASS, className)} {...props} />;
}
