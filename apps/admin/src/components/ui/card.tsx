import { cn } from "@repo/ui";
import type { ReactElement, ReactNode } from "react";

/** Framed admin surface panel with consistent border and subtle elevation. */
export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <section className={cn("rounded-lg border border-[#e2ddd2] bg-white p-5 shadow-xs", className)}>
      {children}
    </section>
  );
}
