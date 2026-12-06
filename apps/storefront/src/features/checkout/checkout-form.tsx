"use client";

import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Lock, Package, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient, type OrderDetailDTO } from "../../lib/api";
import { customerTokenKey, readCampaign, readReferral } from "../account/session";
import { useCart } from "../cart/cart-context";

/**
 * Chinese Haitao checkout flow with +86 mobile support, China/worldwide shipping address,
 * three Swiss customs packing modes, idempotent order creation, and one-click Hosted Demo confirmation.
 */
export function CheckoutForm({ locale }: { locale: StoreLocale }): ReactElement {
  const { currency, items, quote: baseQuote, clearCart } = useCart();
  const copy = getDictionary(locale);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("+86 ");
  const [shippingCountry, setShippingCountry] = useState("CN");
  const [shippingState, setShippingState] = useState("上海市");
  const [shippingCity, setShippingCity] = useState("静安区");
  const [shippingAddressLine1, setShippingAddressLine1] = useState("");
  const [shippingPostalCode, setShippingPostalCode] = useState("200040");
  const [shippingPreference, setShippingPreference] = useState<
    "standard_sealed" | "split_parcel" | "gift_humidified"
  >("standard_sealed");
  const [discountCode, setDiscountCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [orderNote, setOrderNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderDetailDTO | null>(null);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `kc-${crypto.randomUUID()}`
      : `kc-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
  );

  useEffect(() => {
    const token = sessionStorage.getItem(customerTokenKey);
    if (!token) return;
    const controller = new AbortController();
    void getStoreApiClient()
      .GET("/v1/customer/me", {
        params: { header: { Authorization: `Bearer ${token}` } },
        signal: controller.signal,
      })
      .then(({ data, response }) => {
        if (data) {
          setAccountEmail(data.email);
          setCustomerEmail(data.email);
          setCustomerName((name) => name || data.full_name);
        } else if (response.status === 401) {
          sessionStorage.removeItem(customerTokenKey);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const discounted = useQuery({
    queryKey: ["checkout-quote", locale, currency, items, appliedCode],
    enabled: Boolean(appliedCode) && items.length > 0,
    queryFn: async () => {
      const result = await getStoreApiClient().POST("/v1/cart/quote", {
        body: {
          locale,
          currency,
          discount_code: appliedCode,
          items: items.map((item) => ({
            sku_id: item.skuId,
            bundle_qty: item.bundleQty,
            quantity: item.quantity,
          })),
        },
      });
      if (!result.data)
        throw new Error(
          result.error?.detail ??
            (locale === "zh" ? "无法核算优惠。" : "Unable to calculate the discount."),
        );
      return result.data;
    },
  });
  const quote = discounted.data ?? baseQuote;

  const handleSubmitOrder = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (items.length === 0) {
      setErrorMessage(copy.checkout.emptyCartNotice);
      return;
    }
    if (
      discountCode.trim() !== appliedCode ||
      (appliedCode && !discounted.data?.applied_discount_code)
    ) {
      setErrorMessage(
        locale === "zh"
          ? "请先应用优惠码，或清除后继续。"
          : "Apply the discount code or clear it before continuing.",
      );
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const client = getStoreApiClient();
      const token = sessionStorage.getItem(customerTokenKey);
      const res = await client.POST("/v1/orders", {
        params: {
          header: {
            "Idempotency-Key": idempotencyKey,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
        body: {
          locale,
          currency,
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim(),
          customer_phone: customerPhone.trim(),
          shipping_country: shippingCountry.trim().toUpperCase(),
          shipping_state: shippingState.trim(),
          shipping_city: shippingCity.trim(),
          shipping_address_line1: shippingAddressLine1.trim(),
          shipping_postal_code: shippingPostalCode.trim(),
          shipping_preference: shippingPreference,
          order_note: orderNote.trim(),
          referral_code: readReferral(),
          discount_code: appliedCode,
          channel_code: "online_store",
          ...readCampaign(),
          items: items.map((item) => ({
            sku_id: item.skuId,
            bundle_qty: item.bundleQty,
            quantity: item.quantity,
          })),
        },
      });
      if (res.error || !res.data) {
        setErrorMessage(res.error?.detail ?? "Order creation failed");
        return;
      }
      setCreatedOrder(res.data);
      clearCart();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoConfirm = async (): Promise<void> => {
    if (!createdOrder) {
      return;
    }
    setConfirming(true);
    setErrorMessage(null);
    try {
      const client = getStoreApiClient();
      const res = await client.POST("/v1/orders/{order_number}/demo-confirm", {
        params: { path: { order_number: createdOrder.order_number } },
        body: { email: createdOrder.customer_email },
      });
      if (res.error || !res.data) {
        setErrorMessage(res.error?.detail ?? "Payment confirmation failed");
        return;
      }
      setCreatedOrder(res.data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setConfirming(false);
    }
  };

  if (createdOrder) {
    const isPaid = createdOrder.status === "paid";
    return (
      <div className="mc-container py-10">
        <div className="mx-auto max-w-2xl rounded border border-[#dcba83] bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <CheckCircle2
              className={`h-8 w-8 shrink-0 ${isPaid ? "text-[#7a9c59]" : "text-[#dcba83]"}`}
              aria-hidden="true"
            />
            <div>
              <h1 className="font-serif text-2xl font-semibold text-[#0f2140]">
                {isPaid ? copy.checkout.orderPaidTitle : copy.checkout.orderCreatedTitle}
              </h1>
              <p className="mt-1 text-sm text-[#5b5b5b]">{copy.checkout.orderCreatedSubtitle}</p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4 rounded bg-[#faf8f4] p-4 text-xs">
            <div>
              <dt className="text-[#6c6558]">{copy.checkout.orderNumberLabel}</dt>
              <dd className="mt-1 font-mono text-sm font-bold text-[#0f2140]">
                {createdOrder.order_number}
              </dd>
            </div>
            <div>
              <dt className="text-[#6c6558]">{copy.cart.total}</dt>
              <dd className="mt-1 text-sm font-bold text-[#0f2140]">
                {formatMinorAmount(createdOrder.total_minor, createdOrder.display_currency, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-[#6c6558]">{copy.tracker.packingLabel}</dt>
              <dd className="mt-1 font-semibold text-[#0f2140]">
                {createdOrder.shipping_preference}
              </dd>
            </div>
            <div>
              <dt className="text-[#6c6558]">Status</dt>
              <dd className="mt-1 font-bold text-[#0f2140]">
                {copy.tracker.statusLabels[createdOrder.status] ?? createdOrder.status}
              </dd>
            </div>
          </dl>

          {errorMessage ? (
            <p className="mt-4 rounded bg-[#fdecec] p-3 text-xs font-medium text-[#ab0000]">
              {errorMessage}
            </p>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-3">
            {createdOrder.status === "pending_payment" ? (
              <button
                type="button"
                disabled={confirming}
                onClick={() => void handleDemoConfirm()}
                className="mc-btn-gold px-6 py-3 text-xs uppercase"
              >
                {confirming ? copy.checkout.confirmingPayment : copy.checkout.confirmDemoPayment}
              </button>
            ) : null}
            <Link
              href={`/${locale}/orders/track?order=${encodeURIComponent(createdOrder.order_number)}&email=${encodeURIComponent(createdOrder.customer_email)}`}
              className="mc-btn-primary px-6 py-3 text-xs uppercase"
            >
              {copy.checkout.viewTrackerButton}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mc-container py-10">
      <div className="mb-8 border-b border-[#e5e1d8] pb-5">
        <h1 className="font-serif text-3xl font-semibold text-[#0f2140]">{copy.checkout.title}</h1>
        <p className="mt-1.5 text-sm text-[#5b5b5b]">{copy.checkout.subtitle}</p>
      </div>

      {items.length === 0 ? (
        <div className="rounded border border-[#e5e1d8] bg-[#faf8f4] p-10 text-center">
          <p className="text-sm text-[#5b5b5b]">{copy.checkout.emptyCartNotice}</p>
          <Link href={`/${locale}/shop`} className="mc-btn-primary mt-5 px-6 py-2.5 text-xs">
            {copy.cart.browseButton}
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmitOrder(e)} className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <label className="block text-sm font-semibold">
              {locale === "zh" ? "优惠码（选填）" : "Discount code (optional)"}
              <input
                className="mt-1 block w-full rounded border px-3 py-2"
                maxLength={40}
                value={discountCode}
                onChange={(event) => {
                  setDiscountCode(event.target.value);
                  if (!event.target.value.trim()) setAppliedCode("");
                }}
              />
            </label>
            <button
              type="button"
              className="mc-btn-primary px-3 py-2"
              onClick={() => {
                const code = discountCode.trim();
                if (code && code === appliedCode) void discounted.refetch();
                else setAppliedCode(code);
              }}
            >
              {locale === "zh" ? "应用优惠码" : "Apply code"}
            </button>
            {discounted.isFetching && (
              <p role="status">{locale === "zh" ? "正在计算优惠…" : "Calculating discount…"}</p>
            )}
            {discounted.isError && (
              <p role="alert" className="text-red-700">
                {discounted.error.message}
              </p>
            )}
            {discounted.data && (
              <p role="status">
                {discounted.data.applied_discount_code
                  ? locale === "zh"
                    ? "优惠已应用"
                    : "Discount applied"
                  : locale === "zh"
                    ? "优惠码无效或未达到订单门槛。"
                    : "The code is inactive or the order minimum was not met."}
              </p>
            )}
            {/* Step 1: Contact */}
            <section className="rounded border border-[#e5e1d8] bg-white p-6">
              <h2 className="mb-4 font-serif text-lg font-semibold text-[#0f2140]">
                {copy.checkout.contactHeading}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.nameLabel} *</span>
                  <input
                    required
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.phoneLabel} *</span>
                  <input
                    required
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
                <label className="block text-xs sm:col-span-2">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.emailLabel} *</span>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    readOnly={Boolean(accountEmail)}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
              </div>
            </section>

            {/* Step 2: Shipping Address */}
            <section className="rounded border border-[#e5e1d8] bg-white p-6">
              <h2 className="mb-4 font-serif text-lg font-semibold text-[#0f2140]">
                {copy.checkout.shippingHeading}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-semibold text-[#0f2140]">
                    {copy.checkout.countryLabel} *
                  </span>
                  <select
                    value={shippingCountry}
                    onChange={(event) => setShippingCountry(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] bg-white px-3 py-2 text-sm text-[#0f2140]"
                  >
                    <option value="CN">中国大陆 (CN · Swiss Post / EMS)</option>
                    <option value="HK">中国香港 (HK · 国际挂号)</option>
                    <option value="MO">中国澳门 (MO)</option>
                    <option value="TW">中国台湾 (TW)</option>
                    <option value="CH">Switzerland (CH)</option>
                    <option value="SG">Singapore (SG)</option>
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.stateLabel} *</span>
                  <input
                    required
                    value={shippingState}
                    onChange={(event) => setShippingState(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.cityLabel} *</span>
                  <input
                    required
                    value={shippingCity}
                    onChange={(event) => setShippingCity(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#0f2140]">
                    {copy.checkout.postalCodeLabel} *
                  </span>
                  <input
                    required
                    value={shippingPostalCode}
                    onChange={(event) => setShippingPostalCode(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
                <label className="block text-xs sm:col-span-2">
                  <span className="font-semibold text-[#0f2140]">
                    {copy.checkout.addressLabel} *
                  </span>
                  <input
                    required
                    value={shippingAddressLine1}
                    onChange={(event) => setShippingAddressLine1(event.target.value)}
                    className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-sm text-[#0f2140]"
                  />
                </label>
              </div>
            </section>

            {/* Step 3: Haitao Packing Mode */}
            <section className="rounded border border-[#e5e1d8] bg-white p-6">
              <h2 className="mb-4 font-serif text-lg font-semibold text-[#0f2140]">
                {copy.checkout.packingHeading}
              </h2>
              <div className="space-y-3">
                {copy.checkout.packingOptions.map((opt) => {
                  const selected = shippingPreference === opt.code;
                  return (
                    <label
                      key={opt.code}
                      className={`flex cursor-pointer items-start gap-3 rounded border p-3.5 transition ${
                        selected
                          ? "border-[#0f2140] bg-[#faf8f4] ring-1 ring-[#dcba83]"
                          : "border-[#e2ddd2] hover:border-[#0f2140]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="shipping_preference"
                        value={opt.code}
                        checked={selected}
                        onChange={() => setShippingPreference(opt.code)}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#0f2140]">{opt.title}</span>
                          <span className="rounded bg-[#0f2140] px-2 py-0.5 text-[10px] font-bold text-[#dcba83]">
                            {opt.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#5b5b5b]">
                          {opt.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <label className="mt-4 block text-xs">
                <span className="font-semibold text-[#0f2140]">{copy.checkout.noteLabel}</span>
                <textarea
                  rows={2}
                  value={orderNote}
                  onChange={(event) => setOrderNote(event.target.value)}
                  placeholder={copy.checkout.notePlaceholder}
                  className="mt-1.5 w-full rounded border border-[#d6d0c4] px-3 py-2 text-xs text-[#0f2140]"
                />
              </label>
            </section>
          </div>

          {/* Order Summary Column */}
          <aside className="lg:col-span-5">
            <div className="sticky top-28 rounded border border-[#e5e1d8] bg-[#faf8f4] p-6">
              <h2 className="flex items-center gap-2 border-b border-[#e5e1d8] pb-3 font-serif text-xl font-semibold text-[#0f2140]">
                <Package className="h-5 w-5 text-[#dcba83]" aria-hidden="true" />
                <span>{copy.checkout.summaryHeading}</span>
              </h2>

              <ul className="mt-4 space-y-3 border-b border-[#e5e1d8] pb-4 text-xs">
                {items.map((item) => {
                  const quoted = quote?.lines.find(
                    (l) => l.sku_id === item.skuId && l.bundle_qty === item.bundleQty,
                  );
                  return (
                    <li
                      key={`${item.skuId}-${item.bundleQty}`}
                      className="flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-[#0f2140]">{item.title}</p>
                        <p className="text-[11px] text-[#5b5b5b]">
                          {item.packagingLabel} · {item.bundleQty * item.quantity}×
                        </p>
                      </div>
                      <span className="font-bold text-[#0f2140]">
                        {quoted
                          ? formatMinorAmount(quoted.line_total_minor, quoted.currency, locale)
                          : "..."}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {quote ? (
                <dl className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#5b5b5b]">{copy.cart.subtotal}</dt>
                    <dd>{formatMinorAmount(quote.subtotal_minor, quote.currency, locale)}</dd>
                  </div>
                  {quote.promo_discount_minor > 0 && (
                    <div className="flex items-center justify-between">
                      <dt>{locale === "zh" ? "优惠码折扣" : "Code discount"}</dt>
                      <dd>
                        -{formatMinorAmount(quote.promo_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  )}
                  {quote.bundle_discount_minor > 0 ? (
                    <div className="flex justify-between text-[#7a9c59]">
                      <dt>{copy.cart.bundleSavings}</dt>
                      <dd>
                        -{formatMinorAmount(quote.bundle_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  ) : null}
                  {quote.tier_discount_minor > 0 ? (
                    <div className="flex justify-between text-[#7a9c59]">
                      <dt>{copy.cart.tierDiscount}</dt>
                      <dd>
                        -{formatMinorAmount(quote.tier_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <dt className="text-[#5b5b5b]">{copy.cart.shipping}</dt>
                    <dd className="font-semibold text-[#0f2140]">
                      {quote.shipping_minor === 0
                        ? copy.cart.freeShippingLabel
                        : formatMinorAmount(quote.shipping_minor, quote.currency, locale)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#5b5b5b]">{copy.cart.taxLabel}</dt>
                    <dd>{formatMinorAmount(quote.tax_minor, quote.currency, locale)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#e0dbd0] pt-3 text-base font-bold text-[#0f2140]">
                    <dt>{copy.cart.total}</dt>
                    <dd>{formatMinorAmount(quote.total_minor, quote.currency, locale)}</dd>
                  </div>
                </dl>
              ) : null}

              {errorMessage ? (
                <p className="mt-4 rounded bg-[#fdecec] p-3 text-xs font-medium text-[#ab0000]">
                  {errorMessage}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="mc-btn-primary mt-5 w-full gap-2 py-3.5 text-xs uppercase sm:text-sm"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting ? copy.checkout.submittingOrder : copy.checkout.submitOrder}
                </span>
              </button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#5b5b5b]">
                <ShieldCheck className="h-4 w-4 text-[#7a9c59]" aria-hidden="true" />
                <span>{copy.pdp.humidityGuarantee}</span>
              </p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
