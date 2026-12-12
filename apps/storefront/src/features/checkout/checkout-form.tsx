"use client";

import { GlassSlideToConfirm } from "@repo/liquid-glass";
import { Button, EmptyState, formatMinorAmount, RadioCardGroup, Select } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Lock, Package, ShieldCheck, ShoppingBag, Tag } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactElement, useEffect, useRef, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import { getStoreApiClient, type OrderDetailDTO } from "../../lib/api";
import {
  clearCustomerSession,
  consumeReferral,
  customerTokenKey,
  readChannelSource,
  readReferral,
} from "../account/session";
import { useCart } from "../cart/cart-context";
import { MAX_CART_LINES, orderLines } from "../cart/cart-stock";
import { QuoteAdjustments } from "../cart/quote-adjustments";
import { HostedPayment } from "../orders/hosted-payment";
import { ImPaymentPanel } from "../orders/im-payment-panel";
import { currentReceipt, finishReceipt, startReceipt } from "./receipt";

const CHECKOUT_NOTICES = {
  zh: {
    updated: "报价已变化，请核对新的应付合计后再次提交。原报价",
    remove: "移除优惠码",
    before: "无券",
    after: "用券",
    diff: "差额",
    lower: "使用此券会增加应付金额，已保留更低的无券价格。",
    pending: "正在核对最近的订单…",
    changed: "购物袋已在其他页面更新，请核对后再提交。",
    recover: "未能找回回执，请通过订单追踪查询。",
  },
  en: {
    updated: "The quote changed. Review the new total and submit again. Previous total",
    remove: "Remove coupon",
    before: "Before",
    after: "With coupon",
    diff: "Difference",
    lower: "This coupon increases the total. The lower price without it has been kept.",
    pending: "Checking your last order…",
    changed: "Your bag changed in another tab. Review it before submitting.",
    recover: "Could not restore your receipt. Use order tracking.",
  },
  ja: {
    updated: "金額が変更されました。新しい合計をご確認の上、再送信してください。変更前",
    remove: "クーポンを外す",
    before: "適用前",
    after: "適用後",
    diff: "差額",
    lower: "クーポンを適用すると高くなるため、安い方の金額を適用しました。",
    pending: "直近の注文を確認中…",
    changed: "別のタブでバッグが変更されました。再度ご確認ください。",
    recover: "明細を取得できませんでした。注文追跡をご利用ください。",
  },
  ko: {
    updated: "금액이 변경되었습니다. 새 합계를 확인하고 다시 제출하세요. 이전 금액",
    remove: "쿠폰 제거",
    before: "적용 전",
    after: "적용 후",
    diff: "차액",
    lower: "쿠폰 적용 시 금액이 증가하여 할인 전 더 낮은 금액을 유지했습니다.",
    pending: "최근 주문 확인 중…",
    changed: "다른 탭에서 장바구니가 변경되었습니다. 다시 확인해 주세요.",
    recover: "영수증을 불러올 수 없습니다. 주문 추적을 이용하세요.",
  },
};

const SHIPPING_COUNTRIES = [
  { value: "CN", label: "中国大陆 (CN · Swiss Post / EMS)" },
  { value: "HK", label: "中国香港 (HK · 国际挂号)" },
  { value: "MO", label: "中国澳门 (MO)" },
  { value: "TW", label: "中国台湾 (TW)" },
  { value: "CH", label: "Switzerland (CH)" },
  { value: "SG", label: "Singapore (SG)" },
] as const;

const INPUT_CLASS =
  "mt-1.5 min-h-11 min-w-0 w-full rounded-lg border border-[#d6d0c4] bg-white px-3 py-2 text-sm text-[#0f2140] placeholder:text-slate-400 focus:border-[#0f2140] focus:outline-none";

const CHECKOUT_EXTRA: Record<
  StoreLocale,
  {
    discountCalcFailed: string;
    applyCodeFirst: string;
    sessionExpired: string;
    orderCreateFailed: string;
    insufficientStock: string;
    paymentConfirmFailed: string;
    orderStatus: string;
    slideError: string;
    namePlaceholder: string;
    statePlaceholder: string;
    cityPlaceholder: string;
    postalPlaceholder: string;
    addressPlaceholder: string;
    discountLabel: string;
    discountPlaceholder: string;
    applyBtn: string;
    calculatingDiscount: string;
    codeApplied: (code: string) => string;
    codeInvalid: string;
    codeDiscount: string;
  }
> = {
  zh: {
    discountCalcFailed: "无法核算优惠。",
    applyCodeFirst: "请先点击「应用」核算优惠码，或清空后继续。",
    sessionExpired: "登录已过期。请重新登录，或确认邮箱后再次提交游客订单。",
    orderCreateFailed: "下单失败，请重试",
    insufficientStock: "部分商品库存不足。请在购物袋中调整数量，或稍后重试。",
    paymentConfirmFailed: "支付确认失败",
    orderStatus: "订单状态",
    slideError: "确认失败，请右滑重试",
    namePlaceholder: "收件人真实姓名",
    statePlaceholder: "例如：上海市 / 广东省",
    cityPlaceholder: "例如：静安区 / 深圳市",
    postalPlaceholder: "例如：200040",
    addressPlaceholder: "街道、门牌号、楼层/房间号",
    discountLabel: "优惠码（选填）",
    discountPlaceholder: "输入优惠码",
    applyBtn: "应用",
    calculatingDiscount: "正在核算优惠…",
    codeApplied: (code) => `优惠码 ${code} 已生效`,
    codeInvalid: "优惠码无效或未达到使用门槛。",
    codeDiscount: "优惠码折扣",
  },
  en: {
    discountCalcFailed: "Unable to calculate the discount.",
    applyCodeFirst: "Apply the discount code or clear it before continuing.",
    sessionExpired:
      "Your session expired. Sign in again or check your email address and resubmit as a guest.",
    orderCreateFailed: "Order creation failed",
    insufficientStock:
      "Some items are low on stock. Adjust the quantities in your bag or try again later.",
    paymentConfirmFailed: "Payment confirmation failed",
    orderStatus: "Order status",
    slideError: "Failed — slide to retry",
    namePlaceholder: "Recipient full name",
    statePlaceholder: "State or Province",
    cityPlaceholder: "City or District",
    postalPlaceholder: "Postal code",
    addressPlaceholder: "Street address, apartment",
    discountLabel: "Discount code (optional)",
    discountPlaceholder: "Enter code",
    applyBtn: "Apply",
    calculatingDiscount: "Calculating discount…",
    codeApplied: (code) => `Code ${code} applied`,
    codeInvalid: "The code is inactive or the order minimum was not met.",
    codeDiscount: "Code discount",
  },
  ja: {
    discountCalcFailed: "割引を計算できませんでした。",
    applyCodeFirst: "続行する前にクーポンコードを適用するか、空欄にしてください。",
    sessionExpired:
      "ログインの有効期限が切れました。再ログインするか、メールアドレスを確認してゲストとして再送信してください。",
    orderCreateFailed: "注文の作成に失敗しました",
    insufficientStock:
      "一部の商品の在庫が不足しています。バッグ内の数量を変更するか、時間をおいて再度お試しください。",
    paymentConfirmFailed: "お支払いの確認に失敗しました",
    orderStatus: "注文ステータス",
    slideError: "確認に失敗しました。スライドして再試行",
    namePlaceholder: "受取人フルネーム",
    statePlaceholder: "例：東京都 / 大阪府",
    cityPlaceholder: "例：港区 / 中央区",
    postalPlaceholder: "例：106-0032",
    addressPlaceholder: "番地・建物名・部屋番号",
    discountLabel: "クーポンコード（任意）",
    discountPlaceholder: "コードを入力",
    applyBtn: "適用",
    calculatingDiscount: "割引を計算中…",
    codeApplied: (code) => `コード ${code} が適用されました`,
    codeInvalid: "コードが無効か、最低注文金額に達していません。",
    codeDiscount: "クーポン割引",
  },
  ko: {
    discountCalcFailed: "할인을 계산할 수 없습니다.",
    applyCodeFirst: "계속하기 전에 할인 코드를 적용하거나 입력란을 비워 주세요.",
    sessionExpired:
      "로그인이 만료되었습니다. 다시 로그인하거나 이메일 주소를 확인한 후 비회원으로 주문을 다시 제출해 주세요.",
    orderCreateFailed: "주문 생성에 실패했습니다",
    insufficientStock:
      "일부 상품의 재고가 부족합니다. 장바구니에서 수량을 조정하거나 잠시 후 다시 시도해 주세요.",
    paymentConfirmFailed: "결제 확인에 실패했습니다",
    orderStatus: "주문 상태",
    slideError: "확인 실패 — 밀어서 다시 시도",
    namePlaceholder: "수령인 성명",
    statePlaceholder: "예: 서울특별시 / 경기도",
    cityPlaceholder: "예: 강남구 / 분당구",
    postalPlaceholder: "예: 06000",
    addressPlaceholder: "도로명 주소, 동/호수",
    discountLabel: "할인 코드 (선택)",
    discountPlaceholder: "코드 입력",
    applyBtn: "적용",
    calculatingDiscount: "할인 계산 중…",
    codeApplied: (code) => `코드 ${code} 적용됨`,
    codeInvalid: "유효하지 않은 코드이거나 최소 주문 금액을 충족하지 않습니다.",
    codeDiscount: "할인 코드 적용",
  },
};

/**
 * Chinese Haitao checkout flow with clean Radix country select, tactile RadioCard packing options,
 * inline promo code inside the order summary card, idempotent ordering, and GlassSlideToConfirm payment.
 */
export function CheckoutForm({ locale }: { locale: StoreLocale }): ReactElement {
  const {
    currency,
    changingCurrency,
    items,
    quote: baseQuote,
    quoteFailed,
    hydrated,
    purchase,
    currentPurchase,
    clearCart,
  } = useCart();
  const queryClient = useQueryClient();
  const notices = CHECKOUT_NOTICES[locale];
  const copy = getDictionary(locale);
  const extra = CHECKOUT_EXTRA[locale];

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
  const receiptTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!createdOrder) return;
    // The receipt replaces the form. Keep the payment controls clear of floating notices.
    window.scrollTo({ top: 0, behavior: "instant" });
    receiptTitle.current?.focus({ preventScroll: true });
  }, [createdOrder]);
  const [recovering, setRecovering] = useState(true);
  const [recoveryFailed, setRecoveryFailed] = useState(false);

  useEffect(() => {
    if (!hydrated || createdOrder || !recovering) return;
    const receipt = currentReceipt();
    if (!receipt || (purchase && receipt.purchase !== purchase)) {
      setRecovering(false);
      return;
    }
    const token = sessionStorage.getItem(customerTokenKey);
    const controller = new AbortController();
    void getStoreApiClient()
      .POST("/v1/orders/lookup", {
        params: { header: token ? { Authorization: `Bearer ${token}` } : {} },
        body: { receipt_key: receipt.key, order_number: receipt.number },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted || sessionStorage.getItem(customerTokenKey) !== token) return;
        if (data) {
          finishReceipt(receipt.purchase, data.order_number);
          if (!receipt.number) consumeReferral(data.referral_code);
          setCreatedOrder(data);
          clearCart(receipt.purchase);
        } else if (!purchase && receipt.number) setRecoveryFailed(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRecoveryFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecovering(false);
      });
    return () => controller.abort();
  }, [clearCart, createdOrder, hydrated, purchase, recovering]);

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
        if (controller.signal.aborted || sessionStorage.getItem(customerTokenKey) !== token) return;
        if (data) {
          setAccountEmail(data.email);
          setCustomerEmail(data.email);
          setCustomerName((name) => name || data.full_name);
        } else if (response.status === 401) {
          clearCustomerSession(token);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const discounted = useQuery({
    queryKey: ["checkout-quote", locale, currency, items, appliedCode],
    retry: false,
    enabled: Boolean(appliedCode) && items.length > 0 && items.length <= MAX_CART_LINES,
    queryFn: async () => {
      const result = await getStoreApiClient().POST("/v1/cart/quote", {
        body: {
          locale,
          currency,
          discount_code: appliedCode,
          items: orderLines(items),
        },
      });
      if (result.response.status === 409) throw new Error(extra.insufficientStock);
      if (!result.data) throw new Error(result.error?.detail ?? extra.discountCalcFailed);
      return result.data;
    },
  });
  // A failed background refetch can retain the previous total in the query cache.
  const discountResult = discounted.isSuccess && !discounted.isFetching ? discounted.data : null;
  const keepLowerPrice = Boolean(
    discountResult && baseQuote && discountResult.total_minor > baseQuote.total_minor,
  );
  const priceDifference =
    discountResult && baseQuote && discountResult.currency === baseQuote.currency
      ? discountResult.total_minor - baseQuote.total_minor
      : null;
  const quote =
    changingCurrency || !baseQuote
      ? null
      : appliedCode && !keepLowerPrice
        ? discountResult
        : baseQuote;
  const needsCode =
    discountCode.trim() !== appliedCode ||
    Boolean(appliedCode && !discountResult?.applied_discount_code);

  const resolvePackingLabel = (code: string): string =>
    copy.checkout.packingOptions.find((option) => option.code === code)?.title ?? code;

  const handleSubmitOrder = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (items.length === 0) {
      setErrorMessage(copy.checkout.emptyCartNotice);
      return;
    }
    if (needsCode) {
      setErrorMessage(extra.applyCodeFirst);
      return;
    }
    if (!quote || submitting || recovering) return;
    if (!purchase || currentPurchase() !== purchase) {
      setErrorMessage(notices.changed);
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const client = getStoreApiClient();
      const token = sessionStorage.getItem(customerTokenKey);
      const referral = readReferral();
      const res = await client.POST("/v1/orders", {
        params: {
          header: {
            "Idempotency-Key": `kc-${purchase}`,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
        body: {
          locale,
          currency,
          quote_version: quote.quote_version,
          receipt_key: startReceipt(purchase),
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
          referral_code: referral,
          discount_code: quote.applied_discount_code,
          channel_code: "online_store",
          utm_source: readChannelSource(),
          items: orderLines(items),
        },
      });
      if (res.response.status === 401 && clearCustomerSession(token)) {
        setAccountEmail("");
        setErrorMessage(extra.sessionExpired);
        return;
      }
      if (res.response.status === 412) {
        setErrorMessage(
          `${notices.updated} ${formatMinorAmount(quote.total_minor, quote.currency, locale)}`,
        );
        await Promise.all(
          ["cart-quote", "checkout-quote"].map((key) =>
            queryClient.invalidateQueries({ queryKey: [key] }),
          ),
        );
        return;
      }
      if (res.response.status === 409) {
        setErrorMessage(extra.insufficientStock);
        return;
      }
      if (res.error || !res.data) {
        setErrorMessage(res.error?.detail ?? extra.orderCreateFailed);
        return;
      }
      finishReceipt(purchase, res.data.order_number);
      consumeReferral(referral);
      setCreatedOrder(res.data);
      clearCart(purchase);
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
      const msg = res.error?.detail ?? extra.paymentConfirmFailed;
      setErrorMessage(msg);
      throw new Error(msg);
    }
    setCreatedOrder(res.data);
  };

  if (!hydrated || recovering)
    return (
      <p className="mc-container py-12 text-center" role="status">
        {notices.pending}
      </p>
    );

  if (createdOrder) {
    const isPaid = ["paid", "processing", "shipped", "delivered"].includes(createdOrder.status);
    return (
      <div className="mc-container scroll-mt-32 wrap-anywhere py-5 md:scroll-mt-44 md:py-10">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#dcba83] bg-white p-4 shadow-sm sm:p-8">
          <div className="flex items-center gap-3.5">
            <CheckCircle2
              className={`h-8 w-8 shrink-0 ${isPaid ? "text-[#5f7d41]" : "text-[#7c6131]"}`}
              aria-hidden="true"
            />
            <div>
              <h1
                ref={receiptTitle}
                tabIndex={-1}
                className="font-serif text-2xl font-semibold text-[#0f2140]"
              >
                {isPaid ? copy.checkout.orderPaidTitle : copy.checkout.orderCreatedTitle}
              </h1>
              {createdOrder.status === "pending_payment" && (
                <p className="mt-1 text-sm text-slate-600">{copy.checkout.orderCreatedSubtitle}</p>
              )}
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
              <dt className="text-xs text-slate-600">{extra.orderStatus}</dt>
              <dd className="mt-1 font-bold text-[#0f2140]">
                {copy.tracker.statusLabels[createdOrder.status] ?? createdOrder.status}
              </dd>
            </div>
          </dl>

          {errorMessage ? (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-[#fdecec] p-3.5 text-sm font-medium text-[#ab0000]"
            >
              {errorMessage}
            </p>
          ) : null}

          {createdOrder.status === "pending_payment" && createdOrder.payment_contacts.length > 0 ? (
            <div className="mt-6">
              <ImPaymentPanel order={createdOrder} locale={locale} />
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <HostedPayment order={createdOrder} locale={locale} />
            {createdOrder.status === "pending_payment" &&
            createdOrder.payment_provider === "hosted_demo" &&
            createdOrder.payment_contacts.length === 0 ? (
              <GlassSlideToConfirm
                size="lg"
                fillClassName="bg-[#0f2140] text-[#dcba83]"
                pendingLabel={copy.checkout.confirmingPayment}
                successLabel={copy.checkout.orderPaidTitle}
                errorLabel={extra.slideError}
                onConfirm={handleDemoConfirm}
                className="w-full sm:max-w-sm"
              >
                {copy.checkout.confirmDemoPayment}
              </GlassSlideToConfirm>
            ) : null}
            <Link
              href={`/${locale}/orders/track?order=${encodeURIComponent(createdOrder.order_number)}`}
              prefetch={false}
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
    <div className="mc-container py-5 md:py-10">
      <div className="mb-5 border-b border-[#e5e1d8] pb-4 md:mb-8">
        <h1 className="font-serif text-3xl font-semibold text-[#0f2140]">{copy.checkout.title}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{copy.checkout.subtitle}</p>
      </div>

      {recoveryFailed && (
        <Link className="block py-4 text-center underline" href={`/${locale}/orders/track`}>
          {notices.recover}
        </Link>
      )}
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
        <form
          onSubmit={(e) => void handleSubmitOrder(e)}
          className="store-checkout grid min-w-0 grid-cols-1 gap-4 wrap-anywhere lg:grid-cols-12 lg:gap-8"
        >
          <div className="min-w-0 space-y-4 lg:col-span-7 lg:space-y-6">
            {/* Step 1: Contact */}
            <section className="rounded-2xl border border-[#e5e1d8] bg-white p-4 sm:p-6">
              <h2 className="mb-4 font-serif text-xl font-semibold text-[#0f2140]">
                {copy.checkout.contactHeading}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.nameLabel} *</span>
                  <input
                    required
                    autoComplete="name"
                    value={customerName}
                    placeholder={extra.namePlaceholder}
                    onChange={(event) => setCustomerName(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.phoneLabel} *</span>
                  <input
                    required
                    type="tel"
                    autoComplete="tel"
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
                    autoComplete="email"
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
            <section className="rounded-2xl border border-[#e5e1d8] bg-white p-4 sm:p-6">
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
                    autoComplete="address-level1"
                    value={shippingState}
                    placeholder={extra.statePlaceholder}
                    onChange={(event) => setShippingState(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold text-[#0f2140]">{copy.checkout.cityLabel} *</span>
                  <input
                    required
                    autoComplete="address-level2"
                    value={shippingCity}
                    placeholder={extra.cityPlaceholder}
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
                    autoComplete="postal-code"
                    value={shippingPostalCode}
                    placeholder={extra.postalPlaceholder}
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
                    autoComplete="street-address"
                    value={shippingAddressLine1}
                    placeholder={extra.addressPlaceholder}
                    onChange={(event) => setShippingAddressLine1(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
            </section>

            {/* Step 3: Haitao Packing Mode (Tactile RadioCardGroup) */}
            <section className="rounded-2xl border border-[#e5e1d8] bg-white p-4 sm:p-6">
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
            <div className="rounded-2xl border border-[#e5e1d8] bg-[#faf8f4] p-4 sm:p-6 lg:sticky lg:top-44">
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
                    {extra.discountLabel}
                  </span>
                  <div className="mt-2 flex gap-2">
                    <input
                      className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#d6d0c4] bg-white px-3 text-sm font-mono uppercase text-[#0f2140] placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-[#0f2140] focus:outline-none"
                      maxLength={40}
                      placeholder={extra.discountPlaceholder}
                      value={discountCode}
                      onChange={(event) => {
                        setDiscountCode(event.target.value);
                        if (event.target.value.trim() !== appliedCode) setAppliedCode("");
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
                      {extra.applyBtn}
                    </Button>
                  </div>
                </label>
                {appliedCode && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                    <span className="break-all text-sm font-semibold">{appliedCode}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      onClick={() => {
                        setAppliedCode("");
                        setDiscountCode("");
                        setErrorMessage(null);
                      }}
                    >
                      {notices.remove}
                    </Button>
                  </div>
                )}
                {discountCode.trim() && !appliedCode ? (
                  <p role="status" className="mt-2 text-xs text-slate-600">
                    {extra.applyCodeFirst}
                  </p>
                ) : null}
                {discounted.isFetching ? (
                  <p role="status" className="mt-2 text-xs text-slate-600">
                    {extra.calculatingDiscount}
                  </p>
                ) : null}
                {discounted.isError ? (
                  <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
                    {discounted.error.message}
                  </p>
                ) : null}
                {discountResult?.applied_discount_code &&
                  appliedCode &&
                  baseQuote &&
                  priceDifference !== null && (
                    <dl className="mt-2 grid gap-1 rounded-lg border border-[#e5e1d8] bg-white p-3 text-sm tabular-nums">
                      <div className="flex items-center justify-between gap-2">
                        <dt>{notices.before}</dt>
                        <dd>
                          {formatMinorAmount(baseQuote.total_minor, baseQuote.currency, locale)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt>{notices.after}</dt>
                        <dd>
                          {formatMinorAmount(
                            discountResult.total_minor,
                            discountResult.currency,
                            locale,
                          )}
                        </dd>
                      </div>
                      <div
                        className={`flex items-center justify-between gap-2 font-bold ${keepLowerPrice ? "text-amber-800" : "text-[#4e722d]"}`}
                      >
                        <dt>{notices.diff}</dt>
                        <dd>
                          {priceDifference > 0 ? "+" : ""}
                          {formatMinorAmount(priceDifference, baseQuote.currency, locale)}
                        </dd>
                      </div>
                    </dl>
                  )}
                {discountResult && appliedCode ? (
                  <p
                    role="status"
                    className={`mt-2 text-xs font-medium ${
                      discountResult.applied_discount_code && !keepLowerPrice
                        ? "text-[#4e722d]"
                        : "text-amber-800"
                    }`}
                  >
                    {keepLowerPrice
                      ? notices.lower
                      : discountResult.applied_discount_code
                        ? extra.codeApplied(discountResult.applied_discount_code)
                        : extra.codeInvalid}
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
                      <dt>{extra.codeDiscount}</dt>
                      <dd>
                        -{formatMinorAmount(quote.promo_discount_minor, quote.currency, locale)}
                      </dd>
                    </div>
                  ) : null}
                  <QuoteAdjustments quote={quote} locale={locale} />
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

              {!quote && (quoteFailed || items.length > MAX_CART_LINES) && (
                <p role="alert" className="mt-4 text-sm text-[#ab0000]">
                  {items.length > MAX_CART_LINES ? copy.cart.lineLimit : copy.cart.quoteFailed}
                </p>
              )}
              {errorMessage ? (
                <p
                  role="alert"
                  className="mt-4 rounded-lg bg-[#fdecec] p-3.5 text-xs font-medium text-[#ab0000]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <Button
                type="submit"
                size="lg"
                disabled={submitting || !quote || needsCode}
                className="mt-5 w-full"
              >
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
