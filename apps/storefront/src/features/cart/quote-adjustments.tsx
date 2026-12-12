import { formatMinorAmount } from "@repo/ui";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { CartQuoteDTO } from "../../lib/api";

export function QuoteAdjustments({ quote, locale }: { quote: CartQuoteDTO; locale: StoreLocale }) {
  const copy = getDictionary(locale);
  return (
    <>
      {" "}
      {quote.bundle_discount_minor > 0 ? (
        <div className="flex justify-between font-medium text-[#4e722d]">
          <dt>{copy.cart.bundleSavings}</dt>
          <dd>-{formatMinorAmount(quote.bundle_discount_minor, quote.currency, locale)}</dd>
        </div>
      ) : null}
      {quote.tier_discount_minor > 0 ? (
        <div className="flex justify-between font-medium text-[#4e722d]">
          <dt>
            {copy.cart.tierDiscount} ({Math.round(quote.tier_discount_bps / 100)}%)
          </dt>
          <dd>-{formatMinorAmount(quote.tier_discount_minor, quote.currency, locale)}</dd>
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
    </>
  );
}
