import { GlassTabs } from "@repo/liquid-glass";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { useAdminLang } from "../layout/admin-shell";
import {
  ActionForm,
  formText,
  NumberField,
  requireSuccess,
  SelectField,
  TextField,
} from "./action-form";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

const MOVEMENT_LABELS: Record<string, { zh: string; en: string }> = {
  purchase_receive: { zh: "采购入库", en: "PO Receipt" },
  transfer_in: { zh: "调拨入库", en: "Transfer In" },
  transfer_out: { zh: "调拨出库", en: "Transfer Out" },
  stocktake: { zh: "盘点调整", en: "Stocktake" },
  order_reserve: { zh: "订单锁库", en: "Order Reserve" },
  order_release: { zh: "超时释库", en: "Order Release" },
  return_restock: { zh: "售后回库", en: "Return Restock" },
  manual_adjust: { zh: "人工调库", en: "Manual Adjust" },
};

function movementLabel(code: string, lang: "zh" | "en"): string {
  const entry = MOVEMENT_LABELS[code];
  return entry ? entry[lang] : code;
}

export function InventoryPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [activeTab, setActiveTab] = useState<"balances" | "po" | "transfers" | "movements">(
    "balances",
  );

  const inventory = useQuery({
    queryKey: ["operations", "inventory"],
    refetchInterval: 15000,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/inventory/overview");
      requireSuccess(result);
      return result.data;
    },
  });

  const skusQuery = useQuery({
    queryKey: ["admin-skus-picker", lang],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/skus", {
        params: { query: { locale: lang, status: "all", stock: "all", q: "", product_id: 0 } },
      });
      return result.data?.skus ?? [];
    },
  });

  const skuOptions = (skusQuery.data ?? []).map((sku) => ({
    value: String(sku.id),
    label: `${sku.sku_code} · ${sku.product_title} (${sku.packaging_label})`,
  }));

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2140]">
            {zh ? "库存作业中心" : "Inventory Operations"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {zh
              ? "瑞士保税库位余额、采购验收入库、跨仓调拨与全链路流水台账。"
              : "Bonded warehouse balances, purchase orders, transfers, and stock movements."}
          </p>
        </div>
        <Link
          to="/skus"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d9d2c5] bg-white px-4 text-sm font-semibold text-[#0f2140] shadow-xs transition hover:border-[#0f2140]/40 hover:bg-[#f6f3ee]"
        >
          <Package className="h-4 w-4 text-[#7c6131]" aria-hidden="true" />
          <span>{zh ? "前往 SKU 规格页" : "Open SKU Catalog"}</span>
        </Link>
      </header>

      <QueryResult query={inventory}>
        {(data) => {
          const locations = data.locations.filter((row) => row.is_active).map((row) => row.code);
          const defaultSkuVal = skuOptions[0]?.value;

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="kc-tabs-rail -mx-3 -my-2 max-w-full px-3 py-2">
                  <GlassTabs
                    aria-label={zh ? "库存作业板块" : "Inventory sections"}
                    size="md"
                    value={activeTab}
                    onValueChange={setActiveTab}
                    highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
                    className="w-max whitespace-nowrap bg-[#eae4d6]"
                    options={[
                      {
                        value: "balances",
                        label: `${zh ? "库位余额" : "Balances"} (${data.balances.length})`,
                      },
                      {
                        value: "po",
                        label: `${zh ? "采购单" : "Purchase Orders"} (${data.purchase_orders.length})`,
                      },
                      {
                        value: "transfers",
                        label: `${zh ? "调拨记录" : "Transfers"} (${data.transfers.length})`,
                      },
                      {
                        value: "movements",
                        label: `${zh ? "库存流水" : "Movements"} (${data.movements.length})`,
                      },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <ActionDialog
                    title={zh ? "新增采购单" : "New Purchase Order"}
                    variant="primary"
                    buttonSize="md"
                  >
                    {(close) => (
                      <ActionForm
                        onSuccess={close}
                        label={zh ? "创建采购单" : "Create PO"}
                        refresh={inventory.refetch}
                        action={async (form) => {
                          requireSuccess(
                            await adminApiClient.POST("/v1/admin/inventory/purchase-orders", {
                              body: {
                                supplier_name: formText(form, "supplier"),
                                sku_id: Number(form.get("sku")),
                                ordered_qty: Number(form.get("qty")),
                                location_code: formText(form, "location"),
                                notes: formText(form, "note"),
                              },
                            }),
                          );
                        }}
                      >
                        <TextField
                          name="supplier"
                          label={zh ? "供应商名称" : "Supplier"}
                          required
                        />
                        {skuOptions.length > 0 ? (
                          <AdminSelect
                            name="sku"
                            label={zh ? "选择雪茄 SKU" : "Select SKU"}
                            defaultValue={defaultSkuVal}
                            options={skuOptions}
                          />
                        ) : (
                          <NumberField name="sku" label="SKU ID" min={1} />
                        )}
                        <NumberField name="qty" label={zh ? "采购数量" : "Quantity"} min={1} />
                        <SelectField
                          name="location"
                          label={zh ? "收货库位" : "Destination"}
                          items={locations}
                        />
                        <TextField name="note" label={zh ? "备注" : "Notes"} />
                      </ActionForm>
                    )}
                  </ActionDialog>

                  <ActionDialog title={zh ? "库存调拨" : "Transfer Stock"} buttonSize="md">
                    {(close) => (
                      <ActionForm
                        onSuccess={close}
                        label={zh ? "确认调拨" : "Submit transfer"}
                        refresh={inventory.refetch}
                        action={async (form) => {
                          requireSuccess(
                            await adminApiClient.POST("/v1/admin/inventory/transfers", {
                              body: {
                                sku_id: Number(form.get("sku")),
                                quantity: Number(form.get("qty")),
                                notes: formText(form, "note"),
                                from_location_code: formText(form, "from"),
                                to_location_code: formText(form, "to"),
                              },
                            }),
                          );
                        }}
                      >
                        {skuOptions.length > 0 ? (
                          <AdminSelect
                            name="sku"
                            label={zh ? "选择雪茄 SKU" : "Select SKU"}
                            defaultValue={defaultSkuVal}
                            options={skuOptions}
                          />
                        ) : (
                          <NumberField name="sku" label="SKU ID" min={1} />
                        )}
                        <NumberField name="qty" label={zh ? "调拨数量" : "Quantity"} min={1} />
                        <SelectField
                          name="from"
                          label={zh ? "调出库位" : "From location"}
                          items={locations}
                        />
                        <SelectField
                          name="to"
                          label={zh ? "调入库位" : "To location"}
                          items={locations}
                        />
                        <TextField name="note" label={zh ? "备注" : "Notes"} />
                      </ActionForm>
                    )}
                  </ActionDialog>

                  <ActionDialog title={zh ? "盘点调整" : "Stocktake"} buttonSize="md">
                    {(close) => (
                      <ActionForm
                        onSuccess={close}
                        label={zh ? "登记实盘数量" : "Record count"}
                        refresh={inventory.refetch}
                        action={async (form) => {
                          requireSuccess(
                            await adminApiClient.POST("/v1/admin/inventory/stocktake", {
                              body: {
                                sku_id: Number(form.get("sku")),
                                location_code: formText(form, "location"),
                                counted_qty: Number(form.get("qty")),
                                reason: formText(form, "reason"),
                              },
                            }),
                          );
                        }}
                      >
                        {skuOptions.length > 0 ? (
                          <AdminSelect
                            name="sku"
                            label={zh ? "选择雪茄 SKU" : "Select SKU"}
                            defaultValue={defaultSkuVal}
                            options={skuOptions}
                          />
                        ) : (
                          <NumberField name="sku" label="SKU ID" min={1} />
                        )}
                        <SelectField
                          name="location"
                          label={zh ? "盘点库位" : "Location"}
                          items={locations}
                        />
                        <NumberField name="qty" label={zh ? "实盘数量" : "Counted qty"} />
                        <TextField name="reason" label={zh ? "盘点说明" : "Reason"} required />
                      </ActionForm>
                    )}
                  </ActionDialog>
                </div>
              </div>

              <div key={activeTab} className="admin-result">
                {activeTab === "balances" ? (
                  <WorkspaceTable
                    rows={data.balances}
                    rowKey={(r) => `${r.sku_id}-${r.location_code}`}
                    columns={[
                      {
                        label: "SKU",
                        sortValue: (r) => r.sku_code,
                        cell: (r) => (
                          <span className="font-mono font-semibold text-[#0f2140]">
                            {r.sku_code}
                          </span>
                        ),
                      },
                      {
                        label: zh ? "库位编码" : "Location",
                        sortValue: (r) => r.location_code,
                        cell: (r) => (
                          <Badge className="border-stone-200 bg-stone-50 font-mono text-slate-700">
                            {r.location_code}
                          </Badge>
                        ),
                      },
                      {
                        label: zh ? "可用数量" : "Available",
                        align: "right",
                        sortValue: (r) => r.quantity,
                        cell: (r) => <span className="font-bold text-[#0f2140]">{r.quantity}</span>,
                      },
                    ]}
                  />
                ) : null}

                {activeTab === "po" ? (
                  <WorkspaceTable
                    rows={data.purchase_orders}
                    rowKey={(r) => r.id}
                    columns={[
                      {
                        label: zh ? "采购单号" : "PO Number",
                        sortValue: (r) => r.po_number,
                        cell: (r) => (
                          <span className="font-mono font-semibold text-[#0f2140]">
                            {r.po_number}
                          </span>
                        ),
                      },
                      {
                        label: zh ? "供应商" : "Supplier",
                        sortValue: (r) => r.supplier_name,
                        cell: (r) => r.supplier_name,
                      },
                      {
                        label: zh ? "目标库位" : "Location",
                        cell: (r) => <span className="font-mono text-xs">{r.location_code}</span>,
                      },
                      {
                        label: zh ? "状态" : "Status",
                        sortValue: (r) => r.status,
                        cell: (r) => (
                          <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
                            {statusLabel(r.status, lang)}
                          </Badge>
                        ),
                      },
                      {
                        label: zh ? "收货操作" : "Receiving",
                        align: "right",
                        cell: (r) =>
                          !r.received_at && ["draft", "ordered"].includes(r.status) ? (
                            <ActionDialog
                              title={`${zh ? "验收入库" : "Receive PO"} · ${r.po_number}`}
                              label={zh ? "验收入库" : "Receive"}
                            >
                              {(close) => (
                                <ActionForm
                                  onSuccess={close}
                                  label={zh ? "确认整单入库" : "Confirm receipt"}
                                  refresh={inventory.refetch}
                                  action={async () => {
                                    requireSuccess(
                                      await adminApiClient.POST(
                                        "/v1/admin/inventory/purchase-orders/{id}/receive",
                                        { params: { path: { id: r.id } } },
                                      ),
                                    );
                                  }}
                                >
                                  <p className="col-span-full text-sm text-slate-700">
                                    {zh ? "确认整单验收入库：" : "Confirm full receipt for "}{" "}
                                    <strong className="font-mono text-[#0f2140]">
                                      {r.po_number}
                                    </strong>
                                  </p>
                                </ActionForm>
                              )}
                            </ActionDialog>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          ),
                      },
                    ]}
                  />
                ) : null}

                {activeTab === "transfers" ? (
                  <WorkspaceTable
                    rows={data.transfers}
                    rowKey={(r) => r.id}
                    columns={[
                      {
                        label: zh ? "调拨单号" : "Transfer #",
                        sortValue: (r) => r.transfer_number,
                        cell: (r) => (
                          <span className="font-mono font-semibold text-[#0f2140]">
                            {r.transfer_number}
                          </span>
                        ),
                      },
                      {
                        label: "SKU",
                        sortValue: (r) => r.sku_code,
                        cell: (r) => <span className="font-mono">{r.sku_code}</span>,
                      },
                      {
                        label: zh ? "调出库位" : "From",
                        cell: (r) => (
                          <span className="font-mono text-xs">{r.from_location_code}</span>
                        ),
                      },
                      {
                        label: zh ? "调入库位" : "To",
                        cell: (r) => (
                          <span className="font-mono text-xs">{r.to_location_code}</span>
                        ),
                      },
                      {
                        label: zh ? "数量" : "Qty",
                        align: "right",
                        sortValue: (r) => r.quantity,
                        cell: (r) => <span className="font-semibold">{r.quantity}</span>,
                      },
                      {
                        label: zh ? "状态" : "Status",
                        cell: (r) => (
                          <Badge className="border-stone-200 bg-stone-50 text-slate-700">
                            {statusLabel(r.status, lang)}
                          </Badge>
                        ),
                      },
                    ]}
                  />
                ) : null}

                {activeTab === "movements" ? (
                  <WorkspaceTable
                    rows={data.movements}
                    rowKey={(r) => r.id}
                    columns={[
                      {
                        label: "SKU",
                        sortValue: (r) => r.sku_code,
                        cell: (r) => <span className="font-mono font-semibold">{r.sku_code}</span>,
                      },
                      {
                        label: zh ? "库位" : "Location",
                        cell: (r) => <span className="font-mono text-xs">{r.location_code}</span>,
                      },
                      {
                        label: zh ? "变动类型" : "Type",
                        cell: (r) => (
                          <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
                            {movementLabel(r.movement_type, lang)}
                          </Badge>
                        ),
                      },
                      {
                        label: zh ? "增减数量" : "Delta",
                        align: "right",
                        sortValue: (r) => r.delta_qty,
                        cell: (r) => (
                          <span
                            className={`font-mono font-bold ${
                              r.delta_qty > 0
                                ? "text-emerald-800"
                                : r.delta_qty < 0
                                  ? "text-rose-700"
                                  : "text-slate-600"
                            }`}
                          >
                            {r.delta_qty > 0 ? `+${r.delta_qty}` : r.delta_qty}
                          </span>
                        ),
                      },
                      {
                        label: zh ? "结存" : "After",
                        align: "right",
                        sortValue: (r) => r.stock_after,
                        cell: (r) => <span className="font-semibold">{r.stock_after}</span>,
                      },
                      { label: zh ? "原因" : "Reason", cell: (r) => r.reason || "—" },
                      {
                        label: zh ? "时间" : "Time",
                        sortValue: (r) => r.created_at,
                        cell: (r) => (
                          <span className="font-mono text-xs text-slate-600">
                            {new Date(r.created_at).toLocaleString(zh ? "zh-CN" : "en-US")}
                          </span>
                        ),
                      },
                    ]}
                  />
                ) : null}
              </div>
            </div>
          );
        }}
      </QueryResult>
    </section>
  );
}
