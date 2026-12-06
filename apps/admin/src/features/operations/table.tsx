import type { ReactNode } from "react";

export function WorkspaceTable<T>({
  rows,
  columns,
  rowKey,
}: {
  rows: readonly T[];
  columns: readonly { label: string; cell: (row: T) => ReactNode }[];
  rowKey: (row: T) => string | number;
}) {
  if (!rows.length)
    return <p className="rounded-xl border border-stone-200 bg-white p-6 text-sm">暂无记录。</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-stone-50">
          <tr>
            {columns.map(({ label }) => (
              <th key={label} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className="transition-colors duration-150 hover:bg-stone-50 motion-reduce:transition-none"
            >
              {columns.map(({ label, cell }) => (
                <td key={label} className="px-4 py-3">
                  {cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
