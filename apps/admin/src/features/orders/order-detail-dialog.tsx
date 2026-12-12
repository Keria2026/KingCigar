import { toast } from "@repo/liquid-glass";
import { Button, DialogSkeleton, formatMinorAmount } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type OrderDetail } from "../../lib/api";
import { ORDER_STATUS_BADGES, packingPrefLabel, statusLabel } from "../../lib/badges";
import { useAdminLang } from "../layout/admin-shell";

const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

/** Centered modal Haitao order fulfillment dialog with status badge, bilingual copy, cancel button, and toast feedback. */
export function OrderDetailDialog({
  orderNumber,
  onClose,
}: {
  orderNumber: string | null;
  onClose: () => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const queryClient = useQueryClient();
  const [nextStatus, setNextStatus] = useState<OrderDetail["status"]>("processing");
  const [carrier, setCarrier] = useState("Swiss Post International / EMS");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [receivedAt, setReceivedAt] = useState("");
  const [expired, setExpired] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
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
      if (!res.data)
        throw new Error(res.error?.detail ?? (zh ? "订单加载失败" : "Failed to load order"));
      return res.data;
    },
  });

  const order = detailQuery.data;
  const verifying =
    nextStatus === "paid" &&
    (order?.status === "cancelled" ||
      (order?.status === "pending_payment" && (expired || order.payment_reported)));
  useEffect(() => {
    if (order?.status !== "pending_payment") {
      setExpired(false);
      return;
    }
    const remaining = Date.parse(order.expires_at) - Date.now();
    setExpired(remaining <= 0);
    if (remaining > 0) {
      const tick = window.setTimeout(() => setExpired(true), remaining + 10);
      return () => window.clearTimeout(tick);
    }
    return undefined;
  }, [order]);

  useEffect(() => {
    if (order) {
      setNextStatus(order.status);
      setCarrier(order.tracking_carrier || "Swiss Post International / EMS");
      setTrackingNumber(order.tracking_number);
      setNote("");
      setReceivedAt("");
      setConfirmDelete(false);
      setErrorMsg(null);
    }
  }, [order]);

  const handleDeleteCancelled = async (): Promise<void> => {
    if (order?.status !== "cancelled") {
      return;
    }
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await adminApiClient.DELETE("/v1/admin/orders/{order_number}", {
        params: { path: { order_number: order.order_number } },
      });
      if (res.error) {
        setErrorMsg(res.error.detail ?? (zh ? "删除失败" : "Delete failed"));
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-orders"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      ]);
      toast.success(zh ? "已取消订单已删除" : "Cancelled order deleted", {
        description: order.order_number,
      });
      onClose();
    } catch {
      setConfirmDelete(false);
      setErrorMsg(
        zh
          ? "未收到删除结果，请刷新订单列表核实后再操作。"
          : "No deletion confirmation received. Refresh the orders list before trying again.",
      );
    } finally {
      setDeleting(false);
    }
  };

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
          ...(verifying && receivedAt ? { received_at: new Date(receivedAt).toISOString() } : {}),
          ...(!order.refund_approved
            ? { tracking_carrier: carrier.trim(), tracking_number: trackingNumber.trim() }
            : {}),
          note: note.trim(),
        },
      });
      if (res.error) {
        setErrorMsg(res.error.detail ?? (zh ? "更新失败" : "Update failed"));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-order-detail", orderNumber] });
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      await Promise.all(
        ["admin-skus", "operations", "operating-report"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success(zh ? "订单状态已保存" : "Order updated", {
        description: `${order.order_number} · ${statusLabel(nextStatus, lang)}`,
      });
      onClose();
    } catch {
      setErrorMsg(
        zh
          ? "未收到保存结果，请刷新订单详情核实后再操作。"
          : "No confirmation received. Refresh the order details before trying again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminDialog
      open={orderNumber !== null}
      onClose={onClose}
      title={`${zh ? "订单详情" : "Order"} · ${orderNumber ?? ""}`}
    >
      {order ? (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4">
            <div>
              <p className="font-bold text-[#0f2140]">{order.customer_name}</p>
              <p className="mt-0.5 text-xs text-slate-600">
                {order.customer_phone} · {order.customer_email}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {zh ? "首次推荐" : "First referral"} · {order.acquisition_code || "—"}　
                {zh ? "本单成交代理" : "Selling partner"} · {order.referral_code || "—"}
              </p>
            </div>
            <Badge
              className={
                ORDER_STATUS_BADGES[order.status] ?? "border-stone-200 bg-stone-50 text-slate-700"
              }
            >
              {statusLabel(order.status, lang)}
            </Badge>
          </div>

          {order.refund_approved && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
              {zh
                ? "退款已批准，已暂停出库。请在售后工单确认收货与回库。"
                : "Refund approved. Shipping is paused. Confirm restocking on the return ticket."}
            </p>
          )}
          {order.exchange_pending && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm">
              {zh
                ? "有待处理的换货申请，请先核对售后工单。"
                : "An exchange request is pending. Review the ticket first."}
            </p>
          )}
          {order.received_at && (
            <p className="rounded-xl bg-emerald-50 p-3 text-sm">
              {zh ? "已核实到账" : "Transfer verified"} ·{" "}
              {new Date(order.received_at).toLocaleString()} · {order.verified_by}
            </p>
          )}
          {order.payment_reported ||
          (order.status === "cancelled" && order.expired_by_worker) ||
          (order.status === "pending_payment" && expired) ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              {order.payment_reported && (
                <strong className="block">
                  {zh
                    ? "支付渠道已通知到账，请核对流水。"
                    : "Payment reported. Check the transfer."}
                </strong>
              )}
              {order.allowed_transitions.includes("paid")
                ? zh
                  ? "已超过预留时间。选择「已付款」并填写实际到账时间，库存充足时才能补确认。"
                  : "Reservation expired. Select Paid and verify the receipt time. Stock is checked before confirmation."
                : zh
                  ? "人工取消的订单不能恢复，请线下核对款项。"
                  : "Manually cancelled. Reconcile the transfer separately."}
            </p>
          ) : order.status === "pending_payment" ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              {zh
                ? "待付款：客户通过 Telegram / WhatsApp 完成付款且与客服核实到账后，将订单状态改为「已付款」并保存。未付款订单在 30 分钟后自动释放库存。"
                : "Awaiting payment: after the customer's transfer is verified over Telegram or WhatsApp, set the status to Paid and save. Unpaid orders release their stock after 30 minutes."}
            </p>
          ) : null}

          <div className="rounded-xl border border-[#e2ddd2] p-4">
            <p className="text-xs font-bold text-slate-600">
              {zh ? "收货地址" : "Shipping address"}
            </p>
            <p className="mt-1 text-slate-800">
              [{order.shipping_country}] {order.shipping_state} {order.shipping_city}{" "}
              {order.shipping_address_line1} ({order.shipping_postal_code})
            </p>
            <p className="mt-2 text-xs font-semibold text-[#1e3872]">
              {packingPrefLabel(order.shipping_preference, lang)}
            </p>
            {order.order_note ? (
              <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-950">
                {zh ? "买家备注：" : "Customer note: "} {order.order_note}
              </p>
            ) : null}
          </div>

          <ul className="space-y-2 rounded-xl border border-[#e2ddd2] p-4 text-sm">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span className="text-[#0f2140]">
                  {item.product_title}{" "}
                  <span className="text-xs text-slate-600">
                    ({item.packaging_label} × {item.total_units})
                  </span>
                </span>
                <span className="shrink-0 font-semibold text-[#0f2140] tabular-nums">
                  {formatMinorAmount(item.line_total_minor, order.display_currency, lang)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="space-y-2 border-t border-stone-200 px-1 pt-3 text-sm tabular-nums">
            {order.display_currency !== "HKD" && (
              <div className="flex items-center justify-between gap-3">
                <dt>
                  {zh ? "订单原币金额" : "Order total"} ({order.display_currency})
                </dt>
                <dd>{formatMinorAmount(order.total_minor, order.display_currency, lang)}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 font-bold text-[#0f2140]">
              <dt>{zh ? "港币结算金额" : "Settlement (HKD)"}</dt>
              <dd>{formatMinorAmount(order.settlement_hkd_minor, "HKD", lang)}</dd>
            </div>
          </dl>

          <form onSubmit={(e) => void handleUpdate(e)} className="space-y-3.5 border-t pt-4">
            <AdminSelect
              label={zh ? "订单状态" : "Order status"}
              value={nextStatus}
              onValueChange={setNextStatus}
              options={ORDER_STATUSES.filter(
                (status) => status === order.status || order.allowed_transitions.includes(status),
              ).map((status) => ({ value: status, label: statusLabel(status, lang) }))}
            />

            {verifying && (
              <label className="block rounded-xl border border-amber-200 bg-amber-50 p-3">
                <span className="font-semibold text-[#0f2140]">
                  {zh ? "实际到账时间（本地时间）" : "Actual receipt time (local)"}
                </span>
                <input
                  type="datetime-local"
                  step="1"
                  required
                  value={receivedAt}
                  onChange={(e) => setReceivedAt(e.target.value)}
                  className={`${ADMIN_INPUT_CLASS} mt-1`}
                />
                <span className="mt-1 block text-xs text-amber-900">
                  {zh ? "下单时间" : "Placed"} · {new Date(order.created_at).toLocaleString()}
                </span>
              </label>
            )}
            <label className="block">
              <span className="font-semibold text-[#0f2140]">{zh ? "承运商" : "Carrier"}</span>
              <input
                disabled={order.refund_approved}
                value={carrier}
                onChange={(event) => setCarrier(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">
                {zh ? "运单号" : "Tracking number"}
              </span>
              <input
                disabled={order.refund_approved}
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                placeholder="RR123456789CH"
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">{zh ? "操作备注" : "Note"}</span>
              <input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1`}
              />
            </label>

            {errorMsg ? (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
              >
                {errorMsg}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-stone-200 pt-3.5">
              <div>
                {order.status === "cancelled" && !order.payment_reported ? (
                  confirmDelete ? (
                    <div className="inline-flex items-center gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={deleting || saving}
                        onClick={() => void handleDeleteCancelled()}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {deleting
                            ? zh
                              ? "删除中…"
                              : "Deleting…"
                            : zh
                              ? "确认永久删除"
                              : "Confirm delete"}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={deleting}
                        onClick={() => setConfirmDelete(false)}
                      >
                        {zh ? "算了" : "Back"}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={saving}
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{zh ? "删除作废单" : "Delete cancelled"}</span>
                    </Button>
                  )
                ) : null}
              </div>
              <div className="flex items-center gap-2.5">
                <Button variant="secondary" onClick={onClose} disabled={saving || deleting}>
                  {zh ? "取消" : "Cancel"}
                </Button>
                <Button type="submit" disabled={saving || deleting}>
                  {saving ? (zh ? "保存中…" : "Saving…") : zh ? "保存订单" : "Save order"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      ) : detailQuery.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 text-sm text-rose-800">
          <span>{detailQuery.error.message}</span>
          <Button variant="secondary" size="sm" onClick={() => void detailQuery.refetch()}>
            {zh ? "重试" : "Retry"}
          </Button>
        </div>
      ) : orderNumber !== null ? (
        <DialogSkeleton />
      ) : null}
    </AdminDialog>
  );
}
