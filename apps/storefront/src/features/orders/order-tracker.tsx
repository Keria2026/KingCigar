"use client";

import { formatMinorAmount } from "@repo/ui";
import { CheckCircle2, PackageSearch, Truck } from "lucide-react";
import { type FormEvent, type ReactElement, useCallback, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient, type OrderDetailDTO } from "../../lib/api";

/** Interactive Haitao order tracker showing state-machine progression and carrier code. */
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
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [email, setEmail] = useState(initialEmail);
  const [order, setOrder] = useState<OrderDetailDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lookup = useCallback(async (targetOrder: string, targetEmail: string): Promise<void> => {
    if (!targetOrder.trim() || !targetEmail.trim()) {
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const client = getStoreApiClient();
      const res = await client.GET("/v1/orders/{order_number}", {
        params: {
          path: { order_number: targetOrder.trim() },
          query: { email: targetEmail.trim() },
        },
      });
      if (res.error || !res.data) {
        setOrder(null);
        setErrorMessage(res.error?.detail ?? "Order not found");
        return;
      }
      setOrder(res.data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialOrderNumber && initialEmail) {
      void lookup(initialOrderNumber, initialEmail);
    }
  }, [initialOrderNumber, initialEmail, lookup]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void lookup(orderNumber, email);
  };

  const handleDemoConfirm = async (): Promise<void> => {
    if (!order) {
      return;
    }
    setConfirming(true);
    setErrorMessage(null);
    try {
      const client = getStoreApiClient();
      const res = await client.POST("/v1/orders/{order_number}/demo-confirm", {
        params: { path: { order_number: order.order_number } },
        body: { email: order.customer_email },
      });
      if (res.data) {
        setOrder(res.data);
      } else {
        setErrorMessage(res.error?.detail ?? "Payment failed");
      }
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="mc-container py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 border-b border-[#e5e1d8] pb-4">
          <h1 className="font-serif text-3xl font-semibold text-[#0f2140]">{copy.tracker.title}</h1>
          <p className="mt-1 text-sm text-[#5b5b5b]">{copy.tracker.subtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid gap-3 rounded border border-[#e5e1d8] bg-[#faf8f4] p-5 sm:grid-cols-12"
        >
          <label className="text-xs sm:col-span-5">
            <span className="font-semibold text-[#0f2140]">{copy.tracker.orderNumberLabel}</span>
            <input
              required
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value)}
              placeholder="KC-20261206-XXXXXX"
              className="mt-1 w-full rounded border border-[#d6d0c4] bg-white px-3 py-2 text-sm text-[#0f2140]"
            />
          </label>
          <label className="text-xs sm:col-span-4">
            <span className="font-semibold text-[#0f2140]">{copy.tracker.emailLabel}</span>
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded border border-[#d6d0c4] bg-white px-3 py-2 text-sm text-[#0f2140]"
            />
          </label>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={loading}
              className="mc-btn-primary w-full gap-1.5 py-2.5 text-xs uppercase"
            >
              <PackageSearch className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? copy.tracker.searching : copy.tracker.lookupButton}</span>
            </button>
          </div>
        </form>

        {errorMessage ? (
          <p className="mt-4 rounded bg-[#fdecec] p-3 text-xs font-medium text-[#ab0000]">
            {errorMessage}
          </p>
        ) : null}

        {order ? (
          <div className="mt-6 space-y-6 rounded border border-[#e5e1d8] bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e1d8] pb-4">
              <div>
                <p className="font-mono text-lg font-bold text-[#0f2140]">{order.order_number}</p>
                <p className="text-xs text-[#5b5b5b]">
                  {order.customer_name} · {order.shipping_city}, {order.shipping_country}
                </p>
              </div>
              <span className="rounded bg-[#0f2140] px-3 py-1 text-xs font-bold text-[#dcba83]">
                {copy.tracker.statusLabels[order.status] ?? order.status}
              </span>
            </div>

            {/* State Machine Progress Bar */}
            <div className="grid grid-cols-5 gap-2">
              {copy.tracker.timelineSteps.map((step, index) => {
                const currentIdx = copy.tracker.timelineSteps.indexOf(order.status);
                const reached = currentIdx >= index;
                return (
                  <div key={step} className="text-center">
                    <div
                      className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${
                        reached
                          ? "border-[#7a9c59] bg-[#7a9c59] text-white"
                          : "border-[#d6d0c4] bg-white text-slate-400"
                      }`}
                    >
                      {reached ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        index + 1
                      )}
                    </div>
                    <p className="mt-1.5 text-[10px] font-semibold text-[#5b5b5b]">
                      {copy.tracker.statusLabels[step] ?? step}
                    </p>
                  </div>
                );
              })}
            </div>

            {order.status === "pending_payment" ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#dcba83] bg-[#fffaf0] p-4 text-xs">
                <span>{copy.tracker.demoConfirmHint}</span>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => void handleDemoConfirm()}
                  className="mc-btn-gold px-4 py-2 text-xs"
                >
                  {confirming ? copy.checkout.confirmingPayment : copy.checkout.confirmDemoPayment}
                </button>
              </div>
            ) : null}

            <dl className="grid gap-3 rounded bg-[#faf8f4] p-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[#6d6658]">{copy.tracker.packingLabel}</dt>
                <dd className="mt-0.5 font-semibold text-[#0f2140]">{order.shipping_preference}</dd>
              </div>
              <div>
                <dt className="text-[#6d6658]">{copy.tracker.carrierLabel}</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#0f2140]">
                  <Truck className="h-3.5 w-3.5 text-[#7a9c59]" aria-hidden="true" />
                  <span>{order.tracking_carrier || "Swiss Post International"}</span>
                </dd>
              </div>
              <div>
                <dt className="text-[#6d6658]">{copy.tracker.trackingCodeLabel}</dt>
                <dd className="mt-0.5 font-mono font-bold text-[#0f2140]">
                  {order.tracking_number || "Pending dispatch"}
                </dd>
              </div>
            </dl>

            <ul className="space-y-2 border-t border-[#ece8df] pt-4 text-xs">
              {order.items.map((line) => (
                <li key={line.sku_id} className="flex justify-between">
                  <span className="text-[#0f2140]">
                    {line.product_title} ({line.packaging_label} × {line.total_units})
                  </span>
                  <span className="font-bold text-[#0f2140]">
                    {formatMinorAmount(line.line_total_minor, order.display_currency, locale)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex justify-between border-t border-[#ece8df] pt-3 text-sm font-bold text-[#0f2140]">
              <span>{copy.cart.total}</span>
              <span>{formatMinorAmount(order.total_minor, order.display_currency, locale)}</span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
