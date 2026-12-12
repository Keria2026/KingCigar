import type { StoreLocale } from "../../i18n/config";
import type { OrderDetailDTO } from "../../lib/api";

const labels = {
  zh: ["前往支付", "暂时无法打开收银台，请联系客服并提供订单号。"],
  en: ["Continue to payment", "Payment link unavailable. Contact support with your order number."],
  ja: ["支払いに進む", "支払いリンクを開けません。注文番号を添えてお問い合わせください。"],
  ko: ["결제하기", "결제 링크를 열 수 없습니다. 주문 번호와 함께 문의해 주세요."],
};

export function paymentLink(value: string) {
  try {
    const url = new URL(value);
    if (url.username || url.password) return;
    if (
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      return url.href;
  } catch {
    return;
  }
  return undefined;
}

export function HostedPayment({ order, locale }: { order: OrderDetailDTO; locale: StoreLocale }) {
  if (
    order.status !== "pending_payment" ||
    order.payment_contacts.length ||
    order.payment_provider === "hosted_demo"
  )
    return null;
  const href = paymentLink(order.payment_session_url);
  return href ? (
    <a
      className="mc-btn-primary inline-flex min-h-11 items-center justify-center px-6 py-3 text-sm"
      href={href}
      referrerPolicy="no-referrer"
    >
      {labels[locale][0]}
    </a>
  ) : (
    <p role="status" className="text-sm text-amber-800">
      {labels[locale][1]}
    </p>
  );
}
