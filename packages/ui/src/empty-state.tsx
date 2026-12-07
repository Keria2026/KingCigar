import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Restrained monochrome heritage empty-state block with optional guidance action. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps): ReactElement {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d9d2c5] bg-[#faf8f4]/70 px-6 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#e2ddd2] bg-white text-[#7c6131]">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-semibold text-[#0f2140]">{title}</p>
      {description ? (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
