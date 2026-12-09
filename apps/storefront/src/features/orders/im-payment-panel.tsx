import { formatMinorAmount } from "@repo/ui";
import { MessageCircle, Send } from "lucide-react";
import type { ReactElement } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { OrderDetailDTO } from "../../lib/api";

const LISTED_ITEM_LIMIT = 5;

function buildPaymentMessage(
  order: OrderDetailDTO,
  locale: StoreLocale,
  template: string,
  moreItemsLabel: string,
): string {
  const lines = order.items
    .slice(0, LISTED_ITEM_LIMIT)
    .map((item) => `- ${item.product_title} (${item.packaging_label} × ${item.total_units})`);
  const hiddenCount = order.items.length - LISTED_ITEM_LIMIT;
  if (hiddenCount > 0) {
    lines.push(moreItemsLabel.replace("{count}", String(hiddenCount)));
  }

  return template
    .replace("{order}", () => order.order_number)
    .replace("{amount}", () => formatMinorAmount(order.total_minor, order.display_currency, locale))
    .replace("{recipient}", () => order.customer_name)
    .replace("{items}", () => lines.join("\n"));
}

/** Manual payment panel: deep links to Telegram / WhatsApp customer service with the order details pre-filled. */
export function ImPaymentPanel({
  order,
  locale,
}: {
  order: OrderDetailDTO;
  locale: StoreLocale;
}): ReactElement | null {
  const copy = getDictionary(locale).tracker.imPayment;
  if (order.payment_contacts.length === 0) {
    return null;
  }

  const message = buildPaymentMessage(order, locale, copy.messageTemplate, copy.moreItems);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#dcba83]/70 bg-[#fffaf0] p-4">
      <p className="text-sm leading-relaxed text-[#0f2140]">{copy.hint}</p>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        {order.payment_contacts.map((contact) => {
          const isTelegram = contact.channel === "telegram";
          const Icon = isTelegram ? Send : MessageCircle;
          return (
            <a
              key={contact.channel}
              href={`${contact.url}?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2.5 rounded-lg border border-[#0f2140] bg-white px-4 text-sm font-semibold text-[#0f2140] transition-colors hover:bg-[#0f2140] hover:text-[#dcba83] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f2140]"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isTelegram ? copy.telegramButton : copy.whatsappButton}</span>
              <span className="font-mono text-xs font-normal opacity-80">{contact.handle}</span>
            </a>
          );
        })}
      </div>
      <p className="text-xs text-slate-600">{copy.confirmNote}</p>
    </div>
  );
}
