import type { ReactElement } from "react";
import { cn } from "./cn";

const SLOT_IDS = [
  "s1",
  "s2",
  "s3",
  "s4",
  "s5",
  "s6",
  "s7",
  "s8",
  "s9",
  "s10",
  "s11",
  "s12",
] as const;

/** Base shimmer skeleton block respecting prefers-reduced-motion. */
export function Skeleton({ className }: { className?: string }): ReactElement {
  return <div aria-hidden="true" className={cn("kc-skeleton rounded-md", className)} />;
}

/** Multi-row table placeholder eliminating height jumps during async fetches. */
export function TableSkeleton({
  rows = 5,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}): ReactElement {
  const rowIds = SLOT_IDS.slice(0, Math.min(rows, SLOT_IDS.length));
  const colIds = SLOT_IDS.slice(0, Math.min(columns, SLOT_IDS.length));

  return (
    <div role="status" aria-label="Loading" className={cn("space-y-3 py-2", className)}>
      <div
        className="grid gap-3 border-b border-[#ece8df] pb-2.5"
        style={{ gridTemplateColumns: `repeat(${colIds.length}, minmax(0, 1fr))` }}
      >
        {colIds.map((colId) => (
          <Skeleton key={`hdr-${colId}`} className="h-3.5 w-20" />
        ))}
      </div>
      {rowIds.map((rowId) => (
        <div
          key={`row-${rowId}`}
          className="grid items-center gap-3 py-2"
          style={{ gridTemplateColumns: `repeat(${colIds.length}, minmax(0, 1fr))` }}
        >
          {colIds.map((colId) => (
            <Skeleton
              key={`cell-${rowId}-${colId}`}
              className={colId === "s1" ? "h-4 w-4/5" : "h-4 w-3/5"}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Centered dialog body skeleton for async detail editors. */
export function DialogSkeleton(): ReactElement {
  return (
    <div role="status" aria-label="Loading" className="space-y-4 py-2">
      <div className="rounded-lg border border-[#ece8df] bg-[#faf8f4] p-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-2 h-3.5 w-64" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
      </div>
      <Skeleton className="h-24 rounded-lg" />
    </div>
  );
}
