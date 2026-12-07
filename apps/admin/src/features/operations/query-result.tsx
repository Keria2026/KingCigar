import { Button, TableSkeleton } from "@repo/ui";
import type { ReactNode } from "react";
import { useAdminLang } from "../layout/admin-shell";

export function QueryResult<T>({
  query,
  children,
  transitionKey,
  skeletonRows = 5,
  skeletonColumns = 5,
}: {
  query: {
    data: T | undefined;
    isPending: boolean;
    isError: boolean;
    error: Error | null;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
  transitionKey?: string;
  skeletonRows?: number;
  skeletonColumns?: number;
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  if (query.isPending) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <TableSkeleton rows={skeletonRows} columns={skeletonColumns} />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
      >
        <span>{query.error?.message ?? (zh ? "加载失败" : "Failed to load data")}</span>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          {zh ? "重试" : "Retry"}
        </Button>
      </div>
    );
  }
  if (query.data === undefined) return null;
  const content = children(query.data);
  return transitionKey === undefined ? (
    content
  ) : (
    <div key={transitionKey} className="admin-result">
      {content}
    </div>
  );
}
