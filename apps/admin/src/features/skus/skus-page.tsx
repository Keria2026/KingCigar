import { Button, formatMinorAmount } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { ADMIN_LABELS } from "../../lib/i18n";
import { resolveAdminMediaUrl } from "../../lib/media";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess } from "../operations/action-form";
import { QueryResult } from "../operations/query-result";
import { SkuEditorDialog } from "./sku-editor-dialog";

/** Cigar SKU catalog, packaging, CHF minor-unit pricing, and real-time stock adjustment page. */
export function SkusPage(): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].skus;
  const zh = lang === "zh";
  const queryClient = useQueryClient();

  const [queryText, setQueryText] = useState("");
  const [productFilter, setProductFilter] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSku, setEditingSku] = useState<SKUItem | null>(null);

  const productsQuery = useQuery({
    queryKey: ["admin-products", lang],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/products", {
        params: { query: { locale: lang } },
      });
      return res.data?.products ?? [];
    },
  });

  const skusQuery = useQuery({
    queryKey: ["admin-skus", lang, queryText, productFilter, statusFilter, stockFilter],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/skus", {
        params: {
          query: {
            locale: lang,
            q: queryText,
            product_id: productFilter,
            status: statusFilter,
            stock: stockFilter,
          },
        },
      });
      requireSuccess(res);
      return res.data?.skus ?? [];
    },
  });

  const refreshInventory = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-skus"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["operations", "inventory"] }),
    ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
        </div>
        <Button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setEditingSku(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {copy.newButton}
        </Button>
      </div>

      <Card>
        <div className="admin-filter-bar mb-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <Input
            type="search"
            aria-label={zh ? "搜索 SKU" : "Search SKUs"}
            value={queryText}
            onChange={(event) => setQueryText(event.target.value)}
            placeholder={copy.searchPlaceholder}
          />
          <AdminSelect
            label={zh ? "按商品筛选" : "Filter by product"}
            hideLabel
            value={productFilter}
            onValueChange={setProductFilter}
            options={[
              { value: 0, label: copy.allProducts },
              ...(productsQuery.data ?? []).map((p) => ({ value: p.id, label: p.title })),
            ]}
          />
          <AdminSelect
            label={zh ? "按 SKU 状态筛选" : "Filter by SKU status"}
            hideLabel
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={[
              { value: "all", label: copy.allStatus },
              { value: "active", label: copy.activeOnly },
              { value: "inactive", label: copy.inactiveOnly },
            ]}
          />
          <AdminSelect
            label={zh ? "按库存筛选" : "Filter by stock"}
            hideLabel
            value={stockFilter}
            onValueChange={setStockFilter}
            options={[
              { value: "all", label: copy.allStock },
              { value: "low", label: copy.lowStockOnly },
              { value: "out", label: copy.outStockOnly },
            ]}
          />
        </div>

        <QueryResult
          query={skusQuery}
          transitionKey={JSON.stringify([queryText, productFilter, statusFilter, stockFilter])}
        >
          {(skus) =>
            skus.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#ece8df] text-slate-500">
                      <th className="pb-2">SKU / Cigar</th>
                      <th className="pb-2">{copy.packagingCol}</th>
                      <th className="pb-2">{copy.priceCol}</th>
                      <th className="pb-2">{copy.stockCol}</th>
                      <th className="pb-2">{copy.statusCol}</th>
                      <th className="pb-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2efe8]">
                    {skus.map((sku) => (
                      <tr key={sku.id}>
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={resolveAdminMediaUrl(sku.image_key || sku.product_image_key)}
                              alt={sku.product_title}
                              className="h-11 w-11 rounded border border-[#ece8df] bg-[#f8f7f4] object-contain p-1"
                            />
                            <div>
                              <p className="font-mono font-bold text-[#0f2140]">{sku.sku_code}</p>
                              <p className="font-medium text-slate-700">{sku.product_title}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3">
                          <p className="font-semibold text-[#0f2140]">{sku.packaging_label}</p>
                          <p className="text-[11px] text-slate-500">
                            {sku.packaging_code} · {sku.sticks_count} sticks
                          </p>
                        </td>
                        <td className="py-3 font-mono">
                          <p className="font-bold text-[#0f2140]">
                            {formatMinorAmount(sku.base_price_chf_cents, "CHF", lang)}
                          </p>
                          {sku.compare_at_chf_cents > sku.base_price_chf_cents ? (
                            <p className="text-[11px] text-slate-400 line-through">
                              {formatMinorAmount(sku.compare_at_chf_cents, "CHF", lang)}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-bold ${
                                sku.is_low_stock ? "text-[#ab0000]" : "text-[#0f2140]"
                              }`}
                            >
                              {sku.available_stock}
                            </span>
                          </div>
                        </td>
                        <td className="py-3">
                          <Badge
                            className={
                              sku.is_active
                                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                : "border-slate-300 bg-slate-100 text-slate-600"
                            }
                          >
                            {sku.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              aria-haspopup="dialog"
                              className="px-2.5 py-1 text-xs"
                              onClick={() => {
                                setEditingSku(sku);
                                setDialogOpen(true);
                              }}
                            >
                              {copy.editButton}
                            </Button>
                            <ActionDialog
                              title={`${zh ? "调整库存" : "Adjust stock"} · ${sku.sku_code}`}
                              label={zh ? "调整库存" : "Adjust stock"}
                            >
                              {(close) => (
                                <ActionForm
                                  label={zh ? "确认调整" : "Update stock"}
                                  refresh={refreshInventory}
                                  onSuccess={close}
                                  action={async (form) => {
                                    const delta = Number(form.get("delta"));
                                    if (!Number.isInteger(delta) || delta === 0) {
                                      throw new Error(
                                        zh
                                          ? "请输入非零整数。"
                                          : "Enter a whole number other than zero.",
                                      );
                                    }
                                    requireSuccess(
                                      await adminApiClient.POST("/v1/admin/skus/{id}/stock", {
                                        params: { path: { id: sku.id }, query: { locale: lang } },
                                        body: { delta, reason: formText(form, "reason") },
                                      }),
                                    );
                                  }}
                                >
                                  <label>
                                    {zh ? "增减数量" : "Stock change"}
                                    <input
                                      className="ops-input"
                                      name="delta"
                                      type="number"
                                      min={-sku.available_stock}
                                      max={2147483647}
                                      step={1}
                                      placeholder="+5 / -1"
                                      required
                                    />
                                  </label>
                                  <label>
                                    {zh ? "备注" : "Reason"}
                                    <input className="ops-input" name="reason" maxLength={160} />
                                  </label>
                                </ActionForm>
                              )}
                            </ActionDialog>
                            <ActionDialog
                              title={`${copy.deleteButton} · ${sku.sku_code}`}
                              label={copy.deleteButton}
                              variant="ghost"
                            >
                              {(close) => (
                                <ActionForm
                                  label={zh ? "确认删除 SKU" : "Delete SKU"}
                                  refresh={refreshInventory}
                                  onSuccess={close}
                                  action={async () => {
                                    requireSuccess(
                                      await adminApiClient.DELETE("/v1/admin/skus/{id}", {
                                        params: { path: { id: sku.id } },
                                      }),
                                    );
                                  }}
                                >
                                  <p className="col-span-full text-sm">
                                    {sku.product_title} · {sku.packaging_label}
                                  </p>
                                </ActionForm>
                              )}
                            </ActionDialog>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-5 text-sm text-slate-600">
                {zh ? "没有匹配的 SKU。" : "No matching SKUs."}
              </p>
            )
          }
        </QueryResult>
      </Card>

      <SkuEditorDialog
        open={dialogOpen}
        sku={editingSku}
        products={productsQuery.data ?? []}
        onClose={() => setDialogOpen(false)}
      />
    </div>
  );
}
