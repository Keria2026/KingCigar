import { EmptyState } from "@repo/ui";
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox } from "lucide-react";
import { Fragment, type ReactNode, useMemo, useState } from "react";
import { useAdminLang } from "../layout/admin-shell";

interface WorkspaceColumn<T> {
  label: string;
  header?: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  sortValue?: (row: T) => string | number;
  className?: string;
}

export function WorkspaceTable<T>({
  rows,
  columns,
  rowKey,
  expandedRowKeys,
  renderExpandedRow,
  emptyTitle,
  emptyDescription,
}: {
  rows: readonly T[];
  columns: readonly WorkspaceColumn<T>[];
  rowKey: (row: T) => string | number;
  expandedRowKeys?: ReadonlySet<string | number>;
  renderExpandedRow?: (row: T) => ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const sortedRows = useMemo(() => {
    if (!sortCol) return rows;
    const activeColumn = columns.find((col) => col.label === sortCol);
    if (!activeColumn?.sortValue) return rows;
    const getter = activeColumn.sortValue;
    return [...rows].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      let diff = 0;
      if (typeof va === "number" && typeof vb === "number") {
        diff = va - vb;
      } else {
        diff = String(va).localeCompare(String(vb), zh ? "zh-CN" : "en");
      }
      return sortDir === "asc" ? diff : -diff;
    });
  }, [columns, rows, sortCol, sortDir, zh]);

  const toggleSort = (label: string): void => {
    if (sortCol !== label) {
      setSortCol(label);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortCol(null);
    }
  };

  if (!rows.length) {
    return (
      <EmptyState
        icon={<Inbox className="h-5 w-5" aria-hidden="true" />}
        title={emptyTitle ?? (zh ? "暂无记录" : "No records found")}
        description={
          emptyDescription ??
          (zh
            ? "尝试调整筛选条件，或点击上方按钮创建新记录。"
            : "Try adjusting your filters or create a new record.")
        }
      />
    );
  }

  return (
    <div className="workspace-table overflow-x-auto rounded-xl border border-[#e2ddd2] bg-white shadow-xs">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 z-10 border-b border-[#e2ddd2] bg-[#faf8f4] text-xs text-slate-600">
          <tr>
            {columns.map((col) => {
              const alignClass =
                col.align === "right"
                  ? "text-right"
                  : col.align === "center"
                    ? "text-center"
                    : "text-left";
              const isSorted = sortCol === col.label;
              return (
                <th
                  key={col.label}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-3 font-semibold ${alignClass}`}
                >
                  {col.header ? (
                    col.header
                  ) : col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.label)}
                      className={`inline-flex cursor-pointer items-center gap-1 font-semibold transition hover:text-[#0f2140] ${
                        col.align === "right" ? "flex-row-reverse" : ""
                      } ${isSorted ? "text-[#0f2140]" : ""}`}
                    >
                      <span>{col.label}</span>
                      {isSorted ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5 text-[#7c6131]" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-[#7c6131]" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0ece3]">
          {sortedRows.map((row) => {
            const key = rowKey(row);
            const isExpanded = Boolean(renderExpandedRow && expandedRowKeys?.has(key));
            return (
              <Fragment key={key}>
                <tr className="transition-colors duration-150 hover:bg-[#faf8f4]/80 motion-reduce:transition-none">
                  {columns.map((col) => {
                    const alignClass =
                      col.align === "right"
                        ? "text-right tabular-nums"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left";
                    return (
                      <td
                        key={col.label}
                        className={`px-4 py-3 align-middle ${alignClass} ${col.className ?? ""}`}
                      >
                        {col.cell(row)}
                      </td>
                    );
                  })}
                </tr>
                {isExpanded && renderExpandedRow ? (
                  <tr className="bg-[#faf8f4]">
                    <td colSpan={columns.length} className="p-0">
                      {renderExpandedRow(row)}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <div className="flex items-center justify-between border-t border-[#f0ece3] bg-[#fcfbf8] px-4 py-2 text-xs text-slate-600 tabular-nums">
        <span>{zh ? `共 ${rows.length} 条记录` : `${rows.length} records`}</span>
        {sortCol ? (
          <button
            type="button"
            onClick={() => setSortCol(null)}
            className="cursor-pointer font-medium text-[#1e3872] hover:underline"
          >
            {zh ? "重置排序" : "Reset sort"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
