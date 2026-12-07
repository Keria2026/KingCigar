"use client";

import { EmptyState, formatMinorAmount, Modal, VernierGauge } from "@repo/ui";
import { Gift, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck, X } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { getDictionary } from "../../i18n/config";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "./cart-context";

/** 380px slide-over shopping bag drawer backed by live backend integer quotes. */
export function CartDrawer(): ReactElement | null {
  const {
    locale,
    currency,
    items,
    quote,
    isDrawerOpen,
    closeDrawer,
    updateItemQuantity,
    removeItem,
  } = useCart();
  const copy = getDictionary(locale);

  const freeShippingThreshold = quote?.free_shipping_threshold_minor ?? 300000;
  const remainingShipping = quote?.amount_to_free_shipping_minor ?? 0;
  const currentNetMerchandise = Math.max(
    0,
    (quote?.subtotal_minor ?? 0) - (quote?.bundle_discount_minor ?? 0),
  );
  const shippingProgressPct =
    freeShippingThreshold > 0
      ? Math.min(100, Math.round((currentNetMerchandise * 100) / freeShippingThreshold))
      : 100;

  return (
    <Modal open={isDrawerOpen} label={copy.cart.drawerTitle} onClose={closeDrawer} placement="end">
      <aside className="kc-modal-surface flex h-full w-full max-w-[380px] flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-[#e5e1d8] bg-[#222f4c] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#dcba83]" aria-hidden="true" />
            <h2 className="font-serif text-lg font-semibold tracking-wide text-white">
              {copy.cart.drawerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label={copy.cart.closeLabel}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-200 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6">
            <EmptyState
              icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
              title={copy.cart.emptyTitle}
              description={copy.cart.emptyBody}
              className="w-full border-none bg-transparent py-4"
              action={
                <Link
                  href={`/${locale}/shop`}
                  onClick={closeDrawer}
                  className="mc-btn-primary px-6 py-2.5 text-sm"
                >
                  {copy.cart.browseButton}
                </Link>
              }
            />
          </div>
        ) : (
          <>
            <div className="border-b border-[#e5e1d8] bg-[#f8f7f4] px-5 py-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#0f2140]">
                <Truck className="h-4 w-4 shrink-0 text-[#5f7d41]" aria-hidden="true" />
                <span>
                  {remainingShipping === 0
                    ? copy.cart.freeShippingUnlocked
                    : copy.cart.freeShippingRemaining.replace(
                        "{amount}",
                        formatMinorAmount(remainingShipping, quote?.currency ?? currency, locale),
                      )}
                </span>
              </div>
              <VernierGauge
                value={shippingProgressPct}
                min={0}
                max={100}
                totalTicks={25}
                tone="olive"
                label={copy.cart.freeShippingLabel}
                readout={`${shippingProgressPct}%`}
                className="mt-2.5 w-full"
              />
              {quote && quote.next_tier_discount_bps > 0 && quote.amount_to_next_tier_minor > 0 ? (
                <p className="mt-2 text-xs text-slate-600">
                  {copy.cart.nextTierRemaining
                    .replace(
                      "{amount}",
                      formatMinorAmount(quote.amount_to_next_tier_minor, quote.currency, locale),
                    )
                    .replace("{pct}", `${Math.round(quote.next_tier_discount_bps / 100)}%`)}
                </p>
              ) : quote && quote.tier_discount_bps > 0 ? (
                <p className="mt-2 text-xs font-semibold text-[#4e722d]">
                  {copy.cart.maxTierUnlocked}
                </p>
              ) : null}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {items.map((item) => {
                const quoted = quote?.lines.find(
                  (line) => line.sku_id === item.skuId && line.bundle_qty === item.bundleQty,
                );
                const imgSrc = resolveMediaUrl(quoted?.primary_image_key ?? item.imageKey);

                return (
                  <div
                    key={`${item.skuId}-${item.bundleQty}`}
                    className="flex gap-3.5 border-b border-[#ece8df] pb-4"
                  >
                    <Link
                      href={`/${locale}/products/${item.productSlug}`}
                      onClick={closeDrawer}
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-[#e5e1d8] bg-[#f8f7f4]"
                    >
                      <img
                        src={imgSrc}
                        alt={quoted?.product_title ?? item.title}
                        className="h-full w-full object-contain p-1.5"
                      />
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/${locale}/products/${item.productSlug}`}
                          onClick={closeDrawer}
                          className="line-clamp-2 font-serif text-sm font-semibold text-[#0f2140] hover:text-[#1e3872]"
                        >
                          {quoted?.product_title ?? item.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeItem(item.skuId, item.bundleQty)}
                          aria-label={copy.cart.removeItem}
                          className="shrink-0 cursor-pointer rounded-md p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-[#ab0000]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {quoted?.packaging_label ?? item.packagingLabel}
                        {item.bundleQty > 1 ? ` · ×${item.bundleQty}` : ""}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#d9d4c9] bg-white">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              updateItemQuantity(item.skuId, item.bundleQty, item.quantity - 1)
                            }
                            className="cursor-pointer px-2.5 py-1.5 text-[#0f2140] hover:bg-[#f8f7f4]"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-8 text-center text-xs font-bold text-[#0f2140] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() =>
                              updateItemQuantity(item.skuId, item.bundleQty, item.quantity + 1)
                            }
                            className="cursor-pointer px-2.5 py-1.5 text-[#0f2140] hover:bg-[#f8f7f4]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="text-right tabular-nums">
                          {quoted ? (
                            <span className="text-sm font-bold text-[#0f2140]">
                              {formatMinorAmount(quoted.line_total_minor, quoted.currency, locale)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">…</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {quote?.free_gift_included ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#dcba83]/60 bg-[#fdfaf3] p-3.5 text-xs text-[#0f2140]">
                  <Gift className="mt-0.5 h-4 w-4 shrink-0 text-[#7c6131]" aria-hidden="true" />
                  <span>{copy.cart.freeGiftUnlocked}</span>
                </div>
              ) : null}
            </div>

            <footer className="border-t border-[#e5e1d8] bg-[#f8f7f4] px-5 py-4">
              {quote ? (
                <dl className="space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <dt>{copy.cart.totalSticksLabel}</dt>
                    <dd className="font-semibold text-[#0f2140]">
                      {quote.total_sticks} {copy.card.sticksUnit}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>{copy.cart.subtotal}</dt>
                    <dd>{formatMinorAmount(quote.subtotal_minor, quote.currency, locale)}</dd>
                  </div>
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
                      <dt>
                        {copy.cart.tierDiscount} ({Math.round(quote.tier_discount_bps / 100)}%)
                      </dt>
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
                  <div className="flex items-baseline justify-between border-t border-[#e0dbd0] pt-2.5 text-sm font-bold text-[#0f2140]">
                    <dt>{copy.cart.total}</dt>
                    <dd className="text-base">
                      {formatMinorAmount(quote.total_minor, quote.currency, locale)}
                    </dd>
                  </div>
                </dl>
              ) : null}

              <Link
                href={`/${locale}/checkout`}
                onClick={closeDrawer}
                className="mc-btn-primary mt-4 w-full py-3 text-sm"
              >
                {copy.cart.checkoutButton}
              </Link>
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-[#5f7d41]" aria-hidden="true" />
                <span>{copy.emptyCartHint}</span>
              </p>
            </footer>
          </>
        )}
      </aside>
    </Modal>
  );
}
