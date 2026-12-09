"use client";

import { GlassSlideToConfirm, toast } from "@repo/liquid-glass";
import { Button, EmptyState, formatMinorAmount, RadioCardGroup, Select } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Lock, Package, ShieldCheck, ShoppingBag, Tag } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient, type OrderDetailDTO } from "../../lib/api";
import { customerTokenKey, readCampaign, readReferral } from "../account/session";
import { useCart } from "../cart/cart-context";
import { ImPaymentPanel } from "../orders/im-payment-panel";

const SHIPPING_COUNTRIES = [
  { value: "CN", label: "中国大陆 (CN · Swiss Post / EMS)" },
  { value: "HK", label: "中国香港 (HK · 国际挂号)" },
  { value: "MO", label: "中国澳门 (MO)" },
  { value: "TW", label: "中国台湾 (TW)" },
  { value: "CH", label: "Switzerland (CH)" },
  { value: "SG", label: "Singapore (SG)" },
] as const;

const INPUT_CLASS =
  "mt-1.5 min-h-10 w-full rounded-lg border border-[#d6d0c4] bg-white px-3 py-2 text-sm text-[#0f2140] placeholder:text-slate-400 focus:border-[#0f2140] focus:outline-none";

/**
 * Chinese Haitao checkout flow with clean Radix country select, tactile RadioCard packing options,
 * inline promo code inside the order summary card, idempotent ordering, and GlassSlideToConfirm payment.
 */
export function CheckoutForm({ locale }: { locale: StoreLocale }): ReactElement {
  const { currency, items, quote: baseQuote, clearCart } = useCart();
  const copy = getDictionary(locale);
  const zh = locale === "zh";

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("+86 ");
  const [shippingCountry, setShippingCountry] = useState("CN");
  const [shippingState, setShippingState] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingAddressLine1, setShippingAddressLine1] = useState("");
  const [shippingPostalCode, setShippingPostalCode] = useState("");
  const [shippingPreference, setShippingPreference] = useState<
    "standard_sealed" | "split_parcel" | "gift_humidified"
  >("standard_sealed");
  const [discountCode, setDiscountCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [orderNote, setOrderNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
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
          result.error?.detail ?? (zh ? "无法核算优惠。" : "Unable to calculate the discount."),
        );
      return result.data;
    },
  });
  const quote = discounted.data ?? baseQuote;

  const resolvePackingLabel = (code: string): string =>
    copy.checkout.packingOptions.find((option) => option.code === code)?.title ?? code;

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
        zh
          ? "请先点击「应用」核算优惠码，或清空后继续。"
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
        setErrorMessage(res.error?.detail ?? (zh ? "下单失败，请重试" : "Order creation failed"));
        return;
      }
      setCreatedOrder(res.data);
      clearCart();
      window.scrollTo({ top: 0, behavior: "instant" });
      toast.success(copy.checkout.orderCreatedTitle, {
        description: res.data.order_number,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoConfirm = async (): Promise<void> => {
    if (!createdOrder) {
      throw new Error("Missing order reference");
    }
    setErrorMessage(null);
    const client = getStoreApiClient();
    const res = await client.POST("/v1/orders/{order_number}/demo-confirm", {
      params: { path: { order_number: createdOrder.order_number } },
      body: { email: createdOrder.customer_email },
    });
    if (res.error || !res.data) {
      const msg = res.error?.detail ?? (zh ? "支付确认失败" : "Payment confirmation failed");
      setErrorMessage(msg);
      toast.error(msg);
      throw new Error(msg);
    }
    setCreatedOrder(res.data);
    toast.success(copy.checkout.orderPaidTitle, {
      description: res.data.order_number,
    });
  };

  if (createdOrder) {
    const isPaid = createdOrder.status === "paid";
    return (
      <div className="mc-container scroll-mt-44 py-10">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#dcba83] bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3.5">
            <CheckCircle2
              className={`h-8 w-8 shrink-0 ${isPaid ? "text-[#5f7d41]" : "text-[#7c6131]"}`}
              aria-hidden="true"
            />
            <div>
              <h1 className="font-serif text-2xl font-semibold text-[#0f2140]">
                {isPaid ? copy.checkout.orderPaidTitle : copy.checkout.orderCreatedTitle}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{copy.checkout.orderCreatedSubtitle}</p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 rounded-xl bg-[#faf8f4] p-5 text-sm tabular-nums sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-600">{copy.checkout.orderNumberLabel}</dt>
              <dd className="mt-1 font-mono font-bold text-[#0f2140]">
                {createdOrder.order_number}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">{copy.cart.total}</dt>
              <dd className="mt-1 font-bold text-[#0f2140]">
                {formatMinorAmount(createdOrder.total_minor, createdOrder.display_currency, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">{copy.tracker.packingLabel}</dt>
              <dd className="mt-1 font-semibold text-[#0f2140]">
                {resolvePackingLabel(createdOrder.shipping_preference)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">{zh ? "订单状态" : "Order status"}</dt>
              <dd className="mt-1 font-bold text-[#0f2140]">
                {copy.tracker.statusLabels[createdOrder.status] ?? createdOrder.status}
              </dd>
            </div>
          </dl>

          {errorMessage ? (
            <p className="mt-4 rounded-lg bg-[#fdecec] p-3.5 text-sm font-medium text-[#ab0000]">
              {errorMessage}
            </p>
          ) : null}

          {createdOrder.status === "pending_payment" && createdOrder.payment_contacts.length > 0 ? (
            <div className="mt-6">
              <ImPaymentPanel order={createdOrder} locale={locale} />
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {createdOrder.status === "pending_payment" &&
            createdOrder.payment_contacts.length === 0 ? (
              <GlassSlideToConfirm
                size="lg"
                fillClassName="bg-[#0f2140] text-[#dcba83]"
                pendingLabel={copy.checkout.confirmingPayment}
                successLabel={copy.checkout.orderPaidTitle}
                errorLabel={zh ? "确认失败，请右滑重试" : "Failed — slide to retry"}
                onConfirm={handleDemoConfirm}
                className="w-full sm:max-w-sm"
              >
                {copy.checkout.confirmDemoPayment}
              </GlassSlideToConfirm>
            ) : null}
            <Link
              href={`/${locale}/orders/track?order=${encodeURIComponent(createdOrder.order_number)}&email=${encodeURIComponent(createdOrder.customer_email)}`}
              className="mc-btn-primary inline-flex h-12 items-center px-6 text-sm"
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
        <p className="mt-1.5 text-sm text-slate-600">{copy.checkout.subtitle}</p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title={copy.cart.emptyTitle}
          description={copy.checkout.emptyCartNotice}
          action={
            <Link href={`/${locale}/shop`} className="mc-btn-primary px-6 py-2.5 text-sm">
              {copy.cart.browseButton}
            </Link>
          }
        />
      ) : (
        <form onSubmit={(e) => void handleSubmitOrder(e)} className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Contact */}
            <section className="rounded-2xl border border-[#e5e1d8] bg-white p-6">
              <h2 className="mb-4 font-serif text-xl font-semibold text-[#0f2140]">
                {copy.checkout.contactHeading}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.nameLabel} *</span>
                  <input
                    required
                    value={customerName}
                    placeholder={zh ? "收件人真实姓名" : "Recipient full name"}
                    onChange={(event) => setCustomerName(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.phoneLabel} *</span>
                  <input
                    required
                    value={customerPhone}
                    placeholder="+86 138 0000 0000"
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.emailLabel} *</span>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    readOnly={Boolean(accountEmail)}
                    placeholder="name@example.com"
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    className={`${INPUT_CLASS} ${accountEmail ? "bg-[#f8f7f4] text-slate-600" : ""}`}
                  />
                </label>
              </div>
            </section>

            {/* Step 2: Shipping Address */}
            <section className="rounded-2xl border border-[#e5e1d8] bg-white p-6">
              <h2 className="mb-4 font-serif text-xl font-semibold text-[#0f2140]">
                {copy.checkout.shippingHeading}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">
                    {copy.checkout.countryLabel} *
                  </span>
                  <Select
                    ariaLabel={copy.checkout.countryLabel}
                    value={shippingCountry}
                    onValueChange={setShippingCountry}
                    options={SHIPPING_COUNTRIES}
                    className="mt-1.5 w-full"
                  />
                </div>
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.stateLabel} *</span>
                  <input
                    required
                    value={shippingState}
                    placeholder={zh ? "例如：上海市 / 广东省" : "State or Province"}
                    onChange={(event) => setShippingState(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.cityLabel} *</span>
                  <input
                    required
                    value={shippingCity}
                    placeholder={zh ? "例如：静安区 / 深圳市" : "City or District"}
                    onChange={(event) => setShippingCity(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">
                    {copy.checkout.postalCodeLabel} *
                  </span>
                  <input
                    required
                    value={shippingPostalCode}
                    placeholder={zh ? "例如：200040" : "Postal code"}
                    onChange={(event) => setShippingPostalCode(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="font-semibold text-[#0f2140]">
                    {copy.checkout.addressLabel} *
                  </span>
                  <input
                    required
                    value={shippingAddressLine1}
                    placeholder={zh ? "街道、门牌号、楼层/房间号" : "Street address, apartment"}
                    onChange={(event) => setShippingAddressLine1(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
            </section>

            {/* Step 3: Haitao Packing Mode (Tactile RadioCardGroup) */}
            <section className="rounded-2xl border border-[#e5e1d8] bg-white p-6">
              <h2 className="mb-4 font-serif text-xl font-semibold text-[#0f2140]">
                {copy.checkout.packingHeading}
              </h2>
              <RadioCardGroup
                name="shipping_preference"
                ariaLabel={copy.checkout.packingHeading}
                value={shippingPreference}
                onValueChange={setShippingPreference}
                options={copy.checkout.packingOptions.map((opt) => ({
                  value: opt.code,
                  title: opt.title,
                  badge: opt.badge,
                  description: opt.description,
                }))}
              />

              <label className="mt-5 block text-sm">
                <span className="font-semibold text-[#0f2140]">{copy.checkout.noteLabel}</span>
                <textarea
                  rows={2}
                  value={orderNote}
                  onChange={(event) => setOrderNote(event.target.value)}
                  placeholder={copy.checkout.notePlaceholder}
                  className={`${INPUT_CLASS} min-h-20 resize-y`}
                />
              </label>
            </section>
          </div>

          {/* Order Summary Column (with integrated inline Discount Code) */}
          <aside className="lg:col-span-5">
            <div className="sticky top-28 rounded-2xl border border-[#e5e1d8] bg-[#faf8f4] p-6">
              <h2 className="flex items-center gap-2 border-b border-[#e5e1d8] pb-3.5 font-serif text-xl font-semibold text-[#0f2140]">
                <Package className="h-5 w-5 text-[#7c6131]" aria-hidden="true" />
                <span>{copy.checkout.summaryHeading}</span>
              </h2>

              <ul className="mt-4 space-y-3 border-b border-[#e5e1d8] pb-4 text-sm">
                {items.map((item) => {
                  const quoted = quote?.lines.find(
                    (l) => l.sku_id === item.skuId && l.bundle_qty === item.bundleQty,
                  );
                  return (
                    <li
                      key={`${item.skuId}-${item.bundleQty}`}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0f2140]">{item.title}</p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {item.packagingLabel} · {item.bundleQty * item.quantity}×
                        </p>
                      </div>
                      <span className="shrink-0 font-bold text-[#0f2140] tabular-nums">
                        {quoted
                          ? formatMinorAmount(quoted.line_total_minor, quoted.currency, locale)
                          : "…"}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {/* Integrated Inline Promo Code */}
              <div className="mt-4 border-b border-[#e5e1d8] pb-4">
                <label className="block text-xs font-semibold text-[#0f2140]">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#7c6131]" aria-hidden="true" />
                    {zh ? "优惠码（选填）" : "Discount code (optional)"}
                  </span>
                  <div className="mt-2 flex gap-2">
                    <input
                      className="min-h-10 flex-1 rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm font-mono uppercase text-[#0f2140] placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-[#0f2140] focus:outline-none"
                      maxLength={40}
                      placeholder={zh ? "输入优惠码" : "Enter code"}
                      value={discountCode}
                      onChange={(event) => {
                        setDiscountCode(event.target.value);
                        if (!event.target.value.trim()) setAppliedCode("");
                      }}
                    />
                    <Button
                      variant="secondary"
                      onClick={() => {
                        const code = discountCode.trim();
                        if (code && code === appliedCode) void discounted.refetch();
                        else setAppliedCode(code);
                      }}
                    >
                      {zh ? "应用" : "Apply"}
                    </Button>
                  </div>
                </label>
                {discounted.isFetching ? (
                  <p role="status" className="mt-2 text-xs text-slate-600">
                    {zh ? "正在核算优惠…" : "Calculating discount…"}
                  </p>
                ) : null}
                {discounted.isError ? (
                  <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
                    {discounted.error.message}
                  </p>
                ) : null}
                {discounted.data && appliedCode ? (
                  <p
                    role="status"
                    className={`mt-2 text-xs font-medium ${
                      discounted.data.applied_discount_code ? "text-[#4e722d]" : "text-amber-800"
                    }`}
                  >
                    {discounted.data.applied_discount_code
                      ? zh
                        ? `优惠码 ${discounted.data.applied_discount_code} 已生效`
                        : `Code ${discounted.data.applied_discount_code} applied`
                      : zh
                        ? "优惠码无效或未达到使用门槛。"
                        : "The code is inactive or the order minimum was not met."}
                  </p>
                ) : null}
              </div>

              {quote ? (
                <dl className="mt-4 space-y-2 text-sm tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <dt>{copy.cart.subtotal}</dt>
                    <dd>{formatMinorAmount(quote.subtotal_minor, quote.currency, locale)}</dd>
                  </div>
                  {quote.promo_discount_minor > 0 ? (
                    <div className="flex items-center justify-between font-medium text-[#4e722d]">
                      <dt>{zh ? "优惠码折扣" : "Code discount"}</dt>
                      <dd>
                        -{formatMinorAmount(quote.promo_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  ) : null}
                  {quote.bundle_discount_minor > 0 ? (
                    <div className="flex justify-between font-medium text-[#4e722d]">
                      <dt>{copy.cart.bundleSavings}</dt>
                      <dd>
                        -{formatMinorAmount(quote.bundle_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  ) : null}
                  {quote.tier_discount_minor > 0 ? (
                    <div className="flex justify-between font-medium text-[#4e722d]">
                      <dt>{copy.cart.tierDiscount}</dt>
                      <dd>
                        -{formatMinorAmount(quote.tier_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-slate-600">
                    <dt>{copy.cart.shipping}</dt>
                    <dd className="font-semibold text-[#0f2140]">
                      {quote.shipping_minor === 0
                        ? copy.cart.freeShippingLabel
                        : formatMinorAmount(quote.shipping_minor, quote.currency, locale)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>{copy.cart.taxLabel}</dt>
                    <dd>{formatMinorAmount(quote.tax_minor, quote.currency, locale)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#e0dbd0] pt-3 text-base font-bold text-[#0f2140]">
                    <dt>{copy.cart.total}</dt>
                    <dd className="text-lg">
                      {formatMinorAmount(quote.total_minor, quote.currency, locale)}
                    </dd>
                  </div>
                </dl>
              ) : null}

              {errorMessage ? (
                <p
                  role="alert"
                  className="mt-4 rounded-lg bg-[#fdecec] p-3.5 text-xs font-medium text-[#ab0000]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <Button type="submit" size="lg" disabled={submitting} className="mt-5 w-full">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting ? copy.checkout.submittingOrder : copy.checkout.submitOrder}
                </span>
              </Button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-[#5f7d41]" aria-hidden="true" />
                <span>{copy.pdp.humidityGuarantee}</span>
              </p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
