import { Button } from "@repo/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAdminLang } from "../layout/admin-shell";

export function PageControls({
  total,
  offset,
  limit,
  onChange,
  label,
  busy = false,
}: {
  total: number;
  offset: number;
  limit: number;
  onChange: (offset: number) => void;
  label: string;
  busy?: boolean;
}) {
  const zh = useAdminLang().lang === "zh";
  if (!offset && total <= limit) return null;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.floor(offset / limit) + 1;
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-stone-200 px-2 py-3 text-sm text-slate-700"
    >
      <span aria-live="polite" className="tabular-nums">
        {total
          ? `${offset + 1}–${Math.min(offset + limit, total)} / ${total}`
          : zh
            ? "此页已无记录"
            : "No rows left on this page"}
      </span>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || page === 1}
          aria-label={zh ? "上一页" : "Previous page"}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <label className="flex items-center gap-2 text-sm tabular-nums">
          <span className="sr-only">{zh ? "跳至页码" : "Jump to page"}</span>
          <input
            type="number"
            key={page}
            min={1}
            max={pages}
            defaultValue={page}
            disabled={busy}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            onBlur={(event) => {
              const next = event.currentTarget.valueAsNumber;
              if (Number.isInteger(next) && next > 0 && next <= pages) onChange((next - 1) * limit);
              else event.currentTarget.value = String(page);
            }}
            className="min-h-9 w-16 rounded-lg border border-stone-300 bg-white px-1 text-center"
          />
          <span>/ {pages}</span>
        </label>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || page >= pages}
          aria-label={zh ? "下一页" : "Next page"}
          onClick={() => onChange(offset + limit)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </nav>
  );
}
