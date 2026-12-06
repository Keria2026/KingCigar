import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { ActionForm, formText, requireSuccess, SelectField, TextField } from "./action-form";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

const statuses = ["requested", "approved", "completed", "rejected"] as const;

export function ReturnsSection() {
  const returns = useQuery({
    queryKey: ["operations", "returns"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/returns");
      requireSuccess(result);
      return result.data?.returns ?? [];
    },
  });

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">退换货</h2>
      <QueryResult query={returns}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: "售后单",
                cell: (r) => (
                  <>
                    {r.return_number}
                    <div>{r.order_number}</div>
                  </>
                ),
              },
              { label: "类型", cell: (r) => (r.return_type === "refund" ? "退款" : "换货") },
              {
                label: "退款金额",
                cell: (r) =>
                  r.return_type === "refund"
                    ? formatMinorAmount(r.refund_cny_minor, "CNY", "zh")
                    : "—",
              },
              { label: "申请原因", cell: (r) => r.reason },
              { label: "状态", cell: (r) => statusLabel(r.status) },
              {
                label: "处理",
                cell: (r) => (
                  <ActionDialog title={`处理售后 · ${r.return_number}`} label="处理售后">
                    {(close) => (
                      <div className="space-y-3">
                        {r.return_type === "refund" && r.currency !== "CNY" && (
                          <p className="my-2 text-sm">
                            原币退款额 {formatMinorAmount(r.refund_minor, r.currency, "zh")}
                          </p>
                        )}
                        <ActionForm
                          onSuccess={close}
                          label="保存售后状态"
                          refresh={returns.refetch}
                          action={async (form) => {
                            const status = statuses.find((item) => item === form.get("status"));
                            if (!status) throw new Error("请选择售后状态。");
                            requireSuccess(
                              await adminApiClient.PATCH("/v1/admin/returns/{id}", {
                                params: { path: { id: r.id } },
                                body: {
                                  status,
                                  admin_note: formText(form, "note"),
                                  restock_items: form.has("restock"),
                                },
                              }),
                            );
                          }}
                        >
                          <SelectField
                            name="status"
                            label="售后状态"
                            items={statuses}
                            value={r.status}
                            labels={{
                              completed: r.return_type === "refund" ? "登记已退款" : "登记已换货",
                            }}
                          />
                          <TextField name="note" label="处理备注" value={r.admin_note} />
                          <label>
                            收货后补回库存
                            <input
                              type="checkbox"
                              name="restock"
                              defaultChecked={r.restock_items}
                            />
                          </label>
                        </ActionForm>
                      </div>
                    )}
                  </ActionDialog>
                ),
              },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}
