"use client";

import { GlassSlideToConfirm } from "@repo/liquid-glass";
import { Button, formatMinorAmount } from "@repo/ui";
import { AlertCircle, CheckCircle2, PackageSearch, Truck } from "lucide-react";
import { type FormEvent, type ReactElement, useCallback, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient, type OrderDetailDTO } from "../../lib/api";
import { customerTokenKey } from "../account/session";
import { currentReceipt } from "../checkout/receipt";
import { HostedPayment } from "./hosted-payment";
import { ImPaymentPanel } from "./im-payment-panel";

const TRACKER_EXTRA: Record<
  StoreLocale,
  {
    notFound: string;
    paymentFailed: string;
    refundedBanner: string;
    cancelledBanner: string;
    slideError: string;
    pendingDispatch: string;
  }
> = {
  zh: {
    notFound: "未找到对应订单",
    paymentFailed: "支付确认失败",
    refundedBanner: "该订单已完成退款，资金将按原支付路径退回。",
    cancelledBanner: "该订单已取消，锁定的雪茄库存已自动释放。",
    slideError: "确认失败，请右滑重试",
    pendingDispatch: "待瑞士仓封装发出",
  },
  en: {
    notFound: "Order not found",
    paymentFailed: "Payment confirmation failed",
    refundedBanner: "This order has been refunded to the original payment method.",
    cancelledBanner: "This order was cancelled and reserved inventory has been released.",
    slideError: "Failed — slide to retry",
    pendingDispatch: "Pending dispatch",
  },
  ja: {
    notFound: "該当する注文が見つかりません",
    paymentFailed: "お支払いの確認に失敗しました",
    refundedBanner: "この注文は返金済みです。元の決済方法へ返金されます。",
    cancelledBanner: "この注文はキャンセルされ、確保されていた在庫は解放されました。",
    slideError: "確認に失敗しました。スライドして再試行",
    pendingDispatch: "ジュネーブ倉庫にて発送準備中",
  },
  ko: {
    notFound: "해당 주문을 찾을 수 없습니다",
    paymentFailed: "결제 확인에 실패했습니다",
    refundedBanner: "이 주문은 환불이 완료되어 원래 결제 수단으로 반환됩니다.",
    cancelledBanner: "이 주문은 취소되었으며 예약된 재고가 해제되었습니다.",
    slideError: "확인 실패 — 밀어서 다시 시도",
    pendingDispatch: "제네바 창고 발송 준비 중",
  },
};

/** Interactive Haitao order tracker with connected timeline, terminal status framing, and GlassSlideToConfirm payment. */
export function OrderTracker({
  locale,
  initialOrderNumber,
  initialEmail,
}: {
  locale: StoreLocale;
  initialOrderNumber: string;
  initialEmail: string;
}): ReactElement {
  const copy = getDictionary(locale);
  const extra = TRACKER_EXTRA[locale];
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [email, setEmail] = useState(initialEmail);
  const [order, setOrder] = useState<OrderDetailDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lookup = useCallback(
    async (targetOrder: string, targetEmail: string): Promise<void> => {
      if (!targetOrder.trim()) return;
      const receipt = currentReceipt();
      const token = !targetEmail.trim() ? sessionStorage.getItem(customerTokenKey) : null;
      const secret =
        !targetEmail.trim() && receipt?.number === targetOrder ? receipt.key : undefined;
      if (!targetEmail.trim() && !token && !secret) return;
      setLoading(true);
      setErrorMessage(null);
      try {
        const client = getStoreApiClient();
        const res = await client.POST("/v1/orders/lookup", {
          params: { header: token ? { Authorization: `Bearer ${token}` } : {} },
          body: {
            order_number: targetOrder.trim(),
            email: targetEmail.trim() || undefined,
            receipt_key: secret,
          },
        });
        if (res.error || !res.data) {
          setOrder(null);
          setErrorMessage(res.error?.detail ?? extra.notFound);
          return;
        }
        setEmail(res.data.customer_email);
        setOrder(res.data);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Network error");
      } finally {
        setLoading(false);
      }
    },
    [extra.notFound],
  );

  useEffect(() => {
    if (initialOrderNumber) {
      void lookup(initialOrderNumber, initialEmail);
    }
  }, [initialOrderNumber, initialEmail, lookup]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void lookup(orderNumber, email);
  };

  const handleDemoConfirm = async (): Promise<void> => {
    if (!order) {
      throw new Error("Missing order");
    }
    setErrorMessage(null);
    const client = getStoreApiClient();
    const res = await client.POST("/v1/orders/{order_number}/demo-confirm", {
      params: { path: { order_number: order.order_number } },
      body: { email: order.customer_email },
    });
    if (res.error || !res.data) {
      const msg = res.error?.detail ?? extra.paymentFailed;
      setErrorMessage(msg);
      throw new Error(msg);
    }
    setOrder(res.data);
  };

  const resolvePackingLabel = (code: string): string =>
    copy.checkout.packingOptions.find((option) => option.code === code)?.title ?? code;

  const isTerminalClosed = order ? ["cancelled", "refunded"].includes(order.status) : false;
  const currentStepIdx = order ? copy.tracker.timelineSteps.indexOf(order.status) : -1;
  const totalSegments = Math.max(1, copy.tracker.timelineSteps.length - 1);
  const progressWidthPct =
    currentStepIdx > 0 ? Math.min(100, Math.round((currentStepIdx * 100) / totalSegments)) : 0;

  return (
    <div className="mc-container wrap-anywhere py-5 md:py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 border-b border-[#e5e1d8] pb-4">
          <h1 className="font-serif text-3xl font-semibold text-[#0f2140]">{copy.tracker.title}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{copy.tracker.subtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-3.5 rounded-2xl border border-[#e5e1d8] bg-[#faf8f4] p-5 sm:grid-cols-12"
        >
          <label className="text-sm sm:col-span-5">
            <span className="font-semibold text-[#0f2140]">{copy.tracker.orderNumberLabel}</span>
            <input
              required
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value)}
              placeholder="KC-20261206-XXXXXX"
              className="mt-1.5 min-h-11 min-w-0 w-full rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm text-[#0f2140] focus:border-[#0f2140] focus:outline-none"
            />
          </label>
          <label className="text-sm sm:col-span-4">
            <span className="font-semibold text-[#0f2140]">{copy.tracker.emailLabel}</span>
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              className="mt-1.5 min-h-11 min-w-0 w-full rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm text-[#0f2140] focus:border-[#0f2140] focus:outline-none"
            />
          </label>
          <div className="flex items-end sm:col-span-3">
            <Button type="submit" disabled={loading} className="min-h-11 w-full">
              <PackageSearch className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? copy.tracker.searching : copy.tracker.lookupButton}</span>
            </Button>
          </div>
        </form>

        {errorMessage ? (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-[#fdecec] p-3.5 text-sm font-medium text-[#ab0000]"
          >
            {errorMessage}
          </p>
        ) : null}

        {order ? (
          <div className="mt-6 space-y-6 rounded-2xl border border-[#e5e1d8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e1d8] pb-4">
              <div>
                <p className="font-mono text-lg font-bold text-[#0f2140]">{order.order_number}</p>
                <p className="mt-0.5 text-sm text-slate-600">
                  {order.customer_name} · {order.shipping_city}, {order.shipping_country}
                </p>
              </div>
              <span
                aria-live="polite"
                className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                  isTerminalClosed
                    ? "border border-rose-200 bg-rose-50 text-rose-800"
                    : "bg-[#0f2140] text-[#dcba83]"
                }`}
              >
                {copy.tracker.statusLabels[order.status] ?? order.status}
              </span>
            </div>

            {/* Connected Progress Timeline or Closed Status Banner */}
            {isTerminalClosed ? (
              <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900">
                <AlertCircle className="h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
                <span>
                  {order.status === "refunded" ? extra.refundedBanner : extra.cancelledBanner}
                </span>
              </div>
            ) : (
              <div className="relative pt-1">
                <div
                  aria-hidden="true"
                  className="absolute left-[10%] right-[10%] top-[18px] h-0.5 bg-[#e5e1d8]"
                />
                <div
                  aria-hidden="true"
                  className="absolute left-[10%] top-[18px] h-0.5 bg-[#5f7d41] transition-all duration-300"
                  style={{ width: `${Math.round(progressWidthPct * 0.8)}%` }}
                />
                <div className="relative grid grid-cols-5 gap-2">
                  {copy.tracker.timelineSteps.map((step, index) => {
                    const reached = currentStepIdx >= index;
                    const active = currentStepIdx === index;
                    return (
                      <div key={step} className="text-center">
                        <div
                          className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
                            reached
                              ? "border-[#5f7d41] bg-[#5f7d41] text-white"
                              : "border-[#d6d0c4] bg-white text-slate-500"
                          } ${active ? "ring-4 ring-[#5f7d41]/20" : ""}`}
                        >
                          {reached ? (
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </div>
                        <p
                          className={`mt-2 text-xs ${
                            reached ? "font-semibold text-[#0f2140]" : "text-slate-600"
                          }`}
                        >
                          {copy.tracker.statusLabels[step] ?? step}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {order.status === "pending_payment" && order.payment_contacts.length > 0 ? (
              <ImPaymentPanel order={order} locale={locale} />
            ) : null}

            <HostedPayment order={order} locale={locale} />
            {order.status === "pending_payment" &&
            order.payment_provider === "hosted_demo" &&
            order.payment_contacts.length === 0 ? (
              <div className="flex flex-col gap-3 rounded-xl border border-[#dcba83]/70 bg-[#fffaf0] p-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-[#0f2140]">{copy.tracker.demoConfirmHint}</span>
                <GlassSlideToConfirm
                  size="md"
                  fillClassName="bg-[#0f2140] text-[#dcba83]"
                  pendingLabel={copy.checkout.confirmingPayment}
                  successLabel={copy.checkout.orderPaidTitle}
                  errorLabel={extra.slideError}
                  onConfirm={handleDemoConfirm}
                  className="w-full sm:w-72 shrink-0"
                >
                  {copy.checkout.confirmDemoPayment}
                </GlassSlideToConfirm>
              </div>
            ) : null}

            <dl className="grid gap-4 rounded-xl bg-[#faf8f4] p-4.5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-600">{copy.tracker.packingLabel}</dt>
                <dd className="mt-1 font-semibold text-[#0f2140]">
                  {resolvePackingLabel(order.shipping_preference)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">{copy.tracker.carrierLabel}</dt>
                <dd className="mt-1 inline-flex items-center gap-1.5 font-semibold text-[#0f2140]">
                  <Truck className="h-4 w-4 text-[#5f7d41]" aria-hidden="true" />
                  <span>{order.tracking_carrier || "Swiss Post International"}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">{copy.tracker.trackingCodeLabel}</dt>
                <dd className="mt-1 font-mono font-bold text-[#0f2140]">
                  {order.tracking_number || extra.pendingDispatch}
                </dd>
              </div>
            </dl>

            <ul className="space-y-2.5 border-t border-[#ece8df] pt-4 text-sm">
              {order.items.map((line) => (
                <li key={line.sku_id} className="flex justify-between gap-4">
                  <span className="text-[#0f2140]">
                    {line.product_title} ({line.packaging_label} × {line.total_units})
                  </span>
                  <span className="shrink-0 font-bold text-[#0f2140] tabular-nums">
                    {formatMinorAmount(line.line_total_minor, order.display_currency, locale)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex justify-between border-t border-[#ece8df] pt-3.5 text-base font-bold text-[#0f2140] tabular-nums">
              <span>{copy.cart.total}</span>
              <span>{formatMinorAmount(order.total_minor, order.display_currency, locale)}</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
