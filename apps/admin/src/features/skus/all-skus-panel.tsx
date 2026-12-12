import { Button, formatMinorAmount } from "@repo/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ZoomIn } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { FilterSearch, ListPanel } from "../../components/ui/list-panel";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { ADMIN_LABELS } from "../../lib/i18n";
import { resolveAdminMediaUrl } from "../../lib/media";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess } from "../operations/action-form";
import { QueryResult } from "../operations/query-result";
import { WorkspaceTable } from "../operations/table";

// Remember unacknowledged adjustments across a refresh. Only an operation ID
// and the request digest are stored. A new confirmed adjustment gets a fresh ID.
const pendingStock = new Map<string, string>();
async function stockOperation(id: number, delta: number, reason: string) {
  const bytes = new TextEncoder().encode(JSON.stringify([id, delta, reason]));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const storage =
    "stock-adjustment." +
    Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
  let key = pendingStock.get(storage);
  try {
    key ??= sessionStorage.getItem(storage) ?? undefined;
  } catch {
    /* Browser storage restricted. */
  }
  key ??= crypto.randomUUID();
  pendingStock.set(storage, key);
  try {
    sessionStorage.setItem(storage, key);
  } catch {
    /* Keep in memory. */
  }
  return {
    key,
    done() {
      pendingStock.delete(storage);
      try {
        sessionStorage.removeItem(storage);
      } catch {
        /* Browser storage restricted. */
      }
    },
  };
}

/** Store-wide flat SKU & low-stock screening panel embedded inside the unified Catalog workspace. */
export function AllSkusPanel({
  brand,
  brandFilter,
  initialQuery = "",
  initialStockFilter = "all",
  onRefresh,
  onEditSku,
  onPreviewSku,
}: {
  brand: string;
  brandFilter: ReactNode;
  initialQuery?: string;
  initialStockFilter?: "all" | "low" | "out";
  onRefresh: () => unknown;
  onEditSku: (sku: SKUItem) => void;
  onPreviewSku: (sku: SKUItem) => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].skus;
  const zh = lang === "zh";

  const [queryText, setQueryText] = useState(initialQuery);

  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">(initialStockFilter);

  useEffect(() => {
    if (initialQuery) {
      setQueryText(initialQuery);

      setStatusFilter("all");
      setStockFilter("all");
    }
  }, [initialQuery]);

  useEffect(() => {
    setStockFilter(initialStockFilter);
  }, [initialStockFilter]);

  const skusQuery = useQuery({
    queryKey: ["admin-skus", lang, queryText, statusFilter, stockFilter],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/skus", {
        params: {
          query: {
            locale: lang,
            q: queryText,

            status: statusFilter,
            stock: stockFilter,
          },
        },
      });
      requireSuccess(res);
      return res.data?.skus ?? [];
    },
  });

  return (
    <ListPanel
      label={zh ? "SKU 筛选" : "SKU filters"}
      toolbarClassName="sku-filters"
      filters={
        <>
          <FilterSearch
            label={zh ? "搜索 SKU" : "Search SKUs"}
            value={queryText}
            onChange={setQueryText}
            placeholder={copy.searchPlaceholder}
          />
          {brandFilter}
          <AdminSelect
            label={zh ? "上架状态" : "Listing status"}
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={[
              { value: "all", label: copy.allStatus },
              { value: "active", label: copy.activeOnly },
              { value: "inactive", label: copy.inactiveOnly },
            ]}
          />
          <AdminSelect
            label={zh ? "库存" : "Stock"}
            value={stockFilter}
            onValueChange={setStockFilter}
            options={[
              { value: "all", label: copy.allStock },
              { value: "low", label: copy.lowStockOnly },
              { value: "out", label: copy.outStockOnly },
            ]}
          />
        </>
      }
    >
      <QueryResult query={skusQuery} skeletonRows={6} skeletonColumns={6}>
        {(skus) => (
          <WorkspaceTable
            rows={brand ? skus.filter((sku) => sku.product_brand === brand) : skus}
            rowKey={(sku) => sku.id}
            emptyTitle={zh ? "没有匹配的 SKU" : "No matching SKUs"}
            emptyDescription={
              zh
                ? "请调整筛选条件，或点击右上角「新增 SKU」创建规格。"
                : "Adjust filters or create a new SKU."
            }
            columns={[
              {
                label: zh ? "SKU / 名称" : "SKU / Cigar",
                sortValue: (sku) => sku.sku_code,
                cell: (sku) => (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={`${zh ? "预览 SKU 图片" : "Preview SKU images"} · ${sku.sku_code}`}
                      title={
                        zh ? "点击预览大图与切换主图" : "Click to preview images & set primary"
                      }
                      onClick={() => onPreviewSku(sku)}
                      className="group relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#ece8df] bg-[#f8f7f4] p-1 transition hover:border-[#0f2140]/45"
                    >
                      <img
                        src={resolveAdminMediaUrl(
                          sku.image_key || sku.product_image_key || "brand/cigar-wharf-logo.png",
                        )}
                        alt={sku.product_title}
                        className="h-full w-full object-contain transition group-hover:scale-105"
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0f2140]/0 opacity-0 transition group-hover:bg-[#0f2140]/35 group-hover:opacity-100">
                        <ZoomIn className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                      </span>
                    </button>
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#0f2140]">{sku.sku_code}</p>
                      <p className="truncate font-medium text-slate-700">{sku.product_title}</p>
                      <p className="text-xs text-slate-500">{sku.product_brand}</p>
                    </div>
                  </div>
                ),
              },
              {
                label: copy.packagingCol,
                sortValue: (sku) => sku.sticks_count,
                cell: (sku) => (
                  <div>
                    <p className="font-semibold text-[#0f2140]">{sku.packaging_label}</p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {sku.sticks_count} {zh ? "支" : "sticks"}
                    </p>
                  </div>
                ),
              },
              {
                label: copy.priceCol,
                align: "right",
                sortValue: (sku) => sku.base_price_hkd_minor,
                cell: (sku) => (
                  <div className="font-mono">
                    <p className="font-bold text-[#0f2140]">
                      {formatMinorAmount(sku.base_price_hkd_minor, "HKD", lang)}
                    </p>
                    {sku.compare_at_hkd_minor > sku.base_price_hkd_minor ? (
                      <p className="text-xs text-slate-500 line-through">
                        {formatMinorAmount(sku.compare_at_hkd_minor, "HKD", lang)}
                      </p>
                    ) : null}
                  </div>
                ),
              },
              {
                label: copy.stockCol,
                align: "right",
                sortValue: (sku) => sku.available_stock,
                cell: (sku) => (
                  <span
                    className={`font-bold ${
                      sku.is_low_stock ? "text-[#ab0000]" : "text-[#0f2140]"
                    }`}
                  >
                    {sku.available_stock}
                  </span>
                ),
              },
              {
                label: copy.statusCol,
                sortValue: (sku) => (sku.is_active ? 1 : 0),
                cell: (sku) => (
                  <Badge
                    className={`whitespace-nowrap ${
                      sku.is_active
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-slate-300 bg-slate-100 text-slate-600"
                    }`}
                  >
                    {sku.is_active ? (zh ? "上架中" : "Active") : zh ? "已下架" : "Inactive"}
                  </Badge>
                ),
              },
              {
                label: zh ? "操作" : "Actions",
                align: "right",
                cell: (sku) => (
                  <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-haspopup="dialog"
                      onClick={() => onEditSku(sku)}
                    >
                      {copy.editButton}
                    </Button>
                    <ActionDialog
                      title={`${zh ? "调整库存" : "Adjust stock"} · ${sku.sku_code}`}
                      label={copy.stockButton}
                      variant="secondary"
                      buttonSize="sm"
                    >
                      {(close) => (
                        <ActionForm
                          label={zh ? "确认调整" : "Update stock"}
                          refresh={onRefresh}
                          onSuccess={close}
                          action={async (form) => {
                            const delta = Number(form.get("delta"));
                            if (!Number.isInteger(delta) || delta === 0) {
                              throw new Error(
                                zh ? "请输入非零整数。" : "Enter a whole number other than zero.",
                              );
                            }
                            const reason = formText(form, "reason");
                            const operation = await stockOperation(sku.id, delta, reason);
                            const result = await adminApiClient.POST("/v1/admin/skus/{id}/stock", {
                              params: { path: { id: sku.id }, query: { locale: lang } },
                              body: { delta, reason, request_key: operation.key },
                            });
                            if (
                              result.data ||
                              (result.response.status >= 400 && result.response.status < 500)
                            )
                              operation.done();
                            requireSuccess(result);
                          }}
                        >
                          <label>
                            <span className="font-medium text-[#0f2140]">
                              {zh ? "增减数量（正数增加 / 负数扣减）" : "Stock change (+/-)"}
                            </span>
                            <input
                              className="ops-input tabular-nums"
                              name="delta"
                              type="number"
                              min={-sku.available_stock}
                              max={2147483647 - sku.available_stock}
                              step={1}
                              placeholder="+5 / -1"
                              required
                            />
                          </label>
                          <label>
                            <span className="font-medium text-[#0f2140]">
                              {zh ? "备注原因" : "Reason"}
                            </span>
                            <input className="ops-input" name="reason" maxLength={160} />
                          </label>
                        </ActionForm>
                      )}
                    </ActionDialog>
                    <ActionDialog
                      title={`${copy.deleteButton} · ${sku.sku_code}`}
                      label={copy.deleteButton}
                      variant="danger"
                      buttonSize="sm"
                    >
                      {(close) => (
                        <ActionForm
                          label={zh ? "确认删除 SKU" : "Delete SKU"}
                          submitVariant="danger"
                          successMessage={zh ? "SKU 规格已删除" : "SKU deleted"}
                          refresh={onRefresh}
                          onSuccess={close}
                          action={async () => {
                            requireSuccess(
                              await adminApiClient.DELETE("/v1/admin/skus/{id}", {
                                params: { path: { id: sku.id } },
                              }),
                            );
                          }}
                        >
                          <p className="col-span-full text-sm text-slate-700">
                            {zh
                              ? "确认删除以下规格？此操作不可撤销："
                              : "Delete this SKU permanently?"}{" "}
                            <strong className="text-[#0f2140]">
                              {sku.product_title} · {sku.packaging_label}
                            </strong>
                          </p>
                        </ActionForm>
                      )}
                    </ActionDialog>
                  </div>
                ),
              },
            ]}
          />
        )}
      </QueryResult>
    </ListPanel>
  );
}
