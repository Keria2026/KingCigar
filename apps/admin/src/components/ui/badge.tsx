import { cn } from "@repo/ui";
import type { ReactElement, ReactNode } from "react";

/** Compact semantic pill badge for admin tables and dialogs. */
export function Badge({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-semibold",
        className,
      )}
    >
      {children}
    </span>
  );
}
