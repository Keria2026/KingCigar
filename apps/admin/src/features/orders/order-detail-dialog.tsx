import { Button, formatMinorAmount } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type OrderDetail } from "../../lib/api";
import { PACKING_PREF_LABELS, statusLabel } from "../../lib/badges";

const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

/** Modal Haitao order fulfillment dialog showing +86 recipient details and status controls. */
export function OrderDetailDialog({
  orderNumber,
  onClose,
}: {
  orderNumber: string | null;
  onClose: () => void;
}): ReactElement {
  const queryClient = useQueryClient();
  const [nextStatus, setNextStatus] = useState<OrderDetail["status"]>("processing");
  const [carrier, setCarrier] = useState("Swiss Post International / EMS");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["admin-order-detail", orderNumber],
    enabled: orderNumber !== null,
    queryFn: async () => {
      if (!orderNumber) {
        return null;
      }
      const res = await adminApiClient.GET("/v1/admin/orders/{order_number}", {
        params: { path: { order_number: orderNumber } },
      });
      if (!res.data) throw new Error(res.error?.detail ?? "订单加载失败");
      return res.data;
    },
  });

  const order = detailQuery.data;

  useEffect(() => {
    if (order) {
      setNextStatus(order.status);
      setCarrier(order.tracking_carrier || "Swiss Post International / EMS");
      setTrackingNumber(order.tracking_number);
      setNote("");
      setErrorMsg(null);
    }
  }, [order]);

  const handleUpdate = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!order) {
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await adminApiClient.PATCH("/v1/admin/orders/{order_number}", {
        params: { path: { order_number: order.order_number } },
        body: {
          status: nextStatus as
            | "pending_payment"
            | "paid"
            | "processing"
            | "shipped"
            | "delivered"
            | "cancelled"
            | "refunded",
          tracking_carrier: carrier.trim(),
          tracking_number: trackingNumber.trim(),
          note: note.trim(),
        },
      });
      if (res.error) {
        setErrorMsg(res.error.detail ?? "Update failed");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-order-detail", orderNumber] });
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminDialog open={orderNumber !== null} onClose={onClose} title={`订单 ${orderNumber ?? ""}`}>
      {order ? (
        <div className="space-y-5 text-xs">
          <div className="flex items-center justify-between rounded border border-[#e2ddd2] bg-[#faf8f4] p-3.5">
            <div>
              <p className="font-bold text-[#0f2140]">{order.customer_name}</p>
              <p className="text-slate-600">
                {order.customer_phone} · {order.customer_email}
              </p>
            </div>
            <span className="font-medium">{statusLabel(order.status)}</span>
          </div>

          <div className="rounded border border-[#e2ddd2] p-3.5">
            <p className="font-bold text-[#0f2140]">收货地址</p>
            <p className="mt-1 text-slate-700">
              [{order.shipping_country}] {order.shipping_state} {order.shipping_city}{" "}
              {order.shipping_address_line1} ({order.shipping_postal_code})
            </p>
            <p className="mt-1.5 font-semibold text-[#1e3872]">
              {PACKING_PREF_LABELS[order.shipping_preference] ?? order.shipping_preference}
            </p>
            {order.order_note ? (
              <p className="mt-1 rounded bg-amber-50 p-2 text-amber-950">
                买家备注： {order.order_note}
              </p>
            ) : null}
          </div>

          <ul className="space-y-2 rounded border border-[#e2ddd2] p-3.5">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span>
                  {item.product_title} ({item.packaging_label} × {item.total_units})
                </span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-stone-200 px-1 pt-3 text-sm tabular-nums">
            {order.display_currency !== "CNY" && (
              <div className="flex items-center justify-between gap-3">
                <dt>支付金额</dt>
                <dd>{formatMinorAmount(order.total_minor, order.display_currency, "zh")}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 font-semibold">
              <dt>结算金额</dt>
              <dd>{formatMinorAmount(order.settlement_cny_minor, "CNY", "zh")}</dd>
            </div>
          </dl>

          <form onSubmit={(e) => void handleUpdate(e)} className="space-y-3 border-t pt-4">
            <AdminSelect
              label="订单状态"
              value={nextStatus}
              onValueChange={setNextStatus}
              options={ORDER_STATUSES.filter(
                (status) => status === order.status || order.allowed_transitions.includes(status),
              ).map((status) => ({ value: status, label: statusLabel(status) }))}
            />

            <label className="block">
              <span className="font-semibold text-[#0f2140]">承运商</span>
              <input
                value={carrier}
                onChange={(event) => setCarrier(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">运单号</span>
              <input
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                placeholder="RR123456789CH"
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">操作备注</span>
              <input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1`}
              />
            </label>

            {errorMsg ? <p className="text-xs font-semibold text-[#ab0000]">{errorMsg}</p> : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="submit" disabled={saving}>
                {saving ? "保存中…" : "保存订单"}
              </Button>
            </div>
          </form>
        </div>
      ) : detailQuery.isError ? (
        <p role="alert" className="text-sm text-red-800">
          {detailQuery.error.message}{" "}
          <button type="button" className="underline" onClick={() => void detailQuery.refetch()}>
            重试
          </button>
        </p>
      ) : orderNumber !== null ? (
        <p role="status" className="text-sm text-slate-600">
          正在加载订单…
        </p>
      ) : null}
    </AdminDialog>
  );
}
