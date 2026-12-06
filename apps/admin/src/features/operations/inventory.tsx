import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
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

export function InventoryPage() {
  const inventory = useQuery({
    queryKey: ["operations", "inventory"],
    refetchInterval: 15000,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/inventory/overview");
      requireSuccess(result);
      return result.data;
    },
  });
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">库存作业</h1>
        <Link to="/skus" className="ops-button">
          查看 SKU 库存
        </Link>
      </header>
      <QueryResult query={inventory}>
        {(data) => {
          const locations = data.locations.filter((row) => row.is_active).map((row) => row.code);
          return (
            <>
              <div className="flex flex-wrap gap-2">
                <ActionDialog title="新增采购单" variant="primary">
                  {(close) => (
                    <ActionForm
                      onSuccess={close}
                      label="创建采购单"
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
                      <TextField name="supplier" label="供应商" required />
                      <NumberField name="sku" label="SKU ID" min={1} />
                      <NumberField name="qty" label="采购数量" min={1} />
                      <SelectField name="location" label="收货库位" items={locations} />
                      <TextField name="note" label="备注" />
                    </ActionForm>
                  )}
                </ActionDialog>
                <ActionDialog title="库存调拨">
                  {(close) => (
                    <ActionForm
                      onSuccess={close}
                      label="确认调拨"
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
                      <NumberField name="sku" label="SKU ID" min={1} />
                      <NumberField name="qty" label="调拨数量" min={1} />
                      <SelectField name="from" label="调出库位" items={locations} />
                      <SelectField name="to" label="调入库位" items={locations} />
                      <TextField name="note" label="备注" />
                    </ActionForm>
                  )}
                </ActionDialog>
                <ActionDialog title="盘点调整">
                  {(close) => (
                    <ActionForm
                      onSuccess={close}
                      label="登记实盘数量"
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
                      <NumberField name="sku" label="SKU ID" min={1} />
                      <SelectField name="location" label="盘点库位" items={locations} />
                      <NumberField name="qty" label="实盘数量" />
                      <TextField name="reason" label="调整原因" required />
                    </ActionForm>
                  )}
                </ActionDialog>
              </div>
              <h2 className="text-lg font-semibold">实时库位余额</h2>
              <WorkspaceTable
                rows={data.balances}
                rowKey={(r) => `${r.sku_id}-${r.location_code}`}
                columns={[
                  { label: "SKU", cell: (r) => `${r.sku_code} · #${r.sku_id}` },
                  { label: "库位", cell: (r) => r.location_code },
                  { label: "可用数量", cell: (r) => r.quantity },
                ]}
              />
              <h2 className="text-lg font-semibold">采购单</h2>
              <WorkspaceTable
                rows={data.purchase_orders}
                rowKey={(r) => r.id}
                columns={[
                  { label: "采购单", cell: (r) => r.po_number },
                  { label: "供应商", cell: (r) => r.supplier_name },
                  { label: "库位", cell: (r) => r.location_code },
                  { label: "状态", cell: (r) => statusLabel(r.status) },
                  {
                    label: "收货",
                    cell: (r) =>
                      !r.received_at && ["draft", "ordered"].includes(r.status) ? (
                        <ActionDialog title={`验收入库 · ${r.po_number}`} label="验收入库">
                          {(close) => (
                            <ActionForm
                              onSuccess={close}
                              label="确认整单入库"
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
                              <p>采购单 {r.po_number}</p>
                            </ActionForm>
                          )}
                        </ActionDialog>
                      ) : (
                        "—"
                      ),
                  },
                ]}
              />
              <h2 className="text-lg font-semibold">调拨记录</h2>
              <WorkspaceTable
                rows={data.transfers}
                rowKey={(r) => r.id}
                columns={[
                  { label: "调拨单", cell: (r) => r.transfer_number },
                  { label: "SKU", cell: (r) => r.sku_code },
                  { label: "调出", cell: (r) => r.from_location_code },
                  { label: "调入", cell: (r) => r.to_location_code },
                  { label: "数量", cell: (r) => r.quantity },
                  { label: "状态", cell: (r) => statusLabel(r.status) },
                ]}
              />
              <h2 className="text-lg font-semibold">库存流水</h2>
              <WorkspaceTable
                rows={data.movements}
                rowKey={(r) => r.id}
                columns={[
                  { label: "SKU", cell: (r) => r.sku_code },
                  { label: "库位", cell: (r) => r.location_code },
                  { label: "类型", cell: (r) => r.movement_type },
                  { label: "变动", cell: (r) => r.delta_qty },
                  { label: "结存", cell: (r) => r.stock_after },
                  { label: "原因", cell: (r) => r.reason || "—" },
                  { label: "时间", cell: (r) => new Date(r.created_at).toLocaleString("zh-CN") },
                ]}
              />
            </>
          );
        }}
      </QueryResult>
    </section>
  );
}
