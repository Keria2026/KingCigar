import type { ReactNode } from "react";

export function QueryResult<T>({
  query,
  children,
  transitionKey,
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
}) {
  if (query.isPending)
    return (
      <p role="status" className="py-4 text-sm">
        正在加载…
      </p>
    );
  if (query.isError)
    return (
      <p role="alert" className="py-4 text-sm text-red-800">
        {query.error?.message ?? "加载失败"}{" "}
        <button type="button" onClick={() => void query.refetch()} className="underline">
          重试
        </button>
      </p>
    );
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
