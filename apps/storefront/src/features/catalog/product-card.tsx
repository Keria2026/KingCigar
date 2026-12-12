"use client";

import { formatMinorAmount } from "@repo/ui";
import { Eye, Heart, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useState } from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { ProductCardDTO } from "../../lib/api";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { QuickViewModal } from "./quick-view-modal";

/**
 * Restrained luxury cigar card with clean photography (max 1 status badge + wishlist heart),
 * inline critic scores, keyboard-accessible action bar, and WCAG AA readable pricing.
 */
export function ProductCard({
  product,
  locale,
  eager = false,
}: {
  product: ProductCardDTO;
  eager?: boolean;
  locale: StoreLocale;
}): ReactElement {
  const { hydrated, addItem, remainingQuantity, isWishlisted, toggleWishlist } = useCart();
  const copy = getDictionary(locale);
  const [quickMounted, setQuickMounted] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  const wishlisted = isWishlisted(product.slug);
  const inStock = product.total_available_stock > 0;
  const imgSrc = resolveMediaUrl(product.primary_image_key);

  const primaryBadge = product.is_discounted
    ? {
        label: product.discount_percent > 0 ? `−${product.discount_percent}%` : "<1%",
        className: "bg-[#5f7d41] text-white tabular-nums",
      }
    : product.is_new_arrival
      ? {
          label: copy.card.newBadge,
          className: "bg-[#0f2140] text-[#f3dfba]",
        }
      : product.is_featured
        ? {
            label: copy.card.hotBadge,
            className: "bg-[#b45b18] text-white",
          }
        : null;

  return (
    <>
      <article className="sku-card group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#e6e0d5] bg-white transition-[border-color,box-shadow] duration-200 ease-out hover:border-[#c9a66b] hover:shadow-[0_12px_28px_rgba(15,33,64,0.08)]">
        {/* Image Frame (clean photography, max 2 corner items) */}
        <div
          data-offer={product.is_discounted}
          className="sku-photo relative overflow-hidden bg-[#f8f7f4] p-3.5"
        >
          {primaryBadge ? (
            <span
              className={`sku-badge pointer-events-none absolute ${product.is_discounted ? "right-3" : "left-3"} top-3 z-10 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold tracking-wide shadow-xs ${primaryBadge.className}`}
            >
              {primaryBadge.label}
            </span>
          ) : null}

          <button
            type="button"
            aria-label={`${copy.wishlistLabel}: ${product.title}`}
            disabled={!hydrated}
            aria-pressed={wishlisted}
            onClick={() => toggleWishlist(product.slug)}
            className={`sku-heart kc-pressable absolute ${product.is_discounted ? "left-3" : "right-3"} top-3 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full shadow-xs transition ${
              wishlisted
                ? "bg-[#ab0000] text-white"
                : "bg-white/95 text-[#0f2140] hover:text-[#ab0000]"
            }`}
          >
            <Heart
              className="h-4 w-4"
              fill={wishlisted ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </button>

          <Link
            href={`/${locale}/products/${product.slug}`}
            className="sku-open relative block aspect-square overflow-hidden"
          >
            <MediaImage
              loading={eager ? "eager" : "lazy"}
              sizes="(min-width: 1280px) 260px, (min-width: 768px) 30vw, 50vw"
              src={imgSrc}
              alt={product.title}
              width={400}
              height={400}
              className="h-full w-full object-contain will-change-transform transition-transform duration-200 ease-out group-hover:scale-105"
            />
            {!inStock && (
              <span className="absolute inset-x-0 bottom-0 bg-[#0a172d]/85 px-1 py-1 text-center text-xs font-semibold text-white md:hidden">
                {copy.card.outOfStock}
              </span>
            )}
          </Link>

          {/* Hover & Keyboard-Accessible Action Bar */}
          <div className="sku-actions mt-3 grid grid-cols-2 gap-2 opacity-100 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                setQuickMounted(true);
                setQuickOpen(true);
              }}
              className="kc-pressable inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d6cfc2] bg-white px-2 text-xs font-semibold text-[#0f2140] hover:border-[#0f2140]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.card.quickView}</span>
            </button>
            <button
              type="button"
              aria-label={inStock ? copy.card.addToCart : copy.card.outOfStock}
              disabled={
                !hydrated ||
                remainingQuantity(product.sku_id, 1, product.total_available_stock) === 0
              }
              onClick={() =>
                addItem({
                  availableStock: product.total_available_stock,
                  skuId: product.sku_id,
                  bundleQty: 1,
                  quantity: 1,
                  productSlug: product.slug,
                  title: product.title,
                  packagingLabel: product.packaging_label,
                  imageKey: product.primary_image_key,
                  sticksCount: product.sticks_count,
                })
              }
              className="kc-pressable inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#19263f] px-2 text-xs font-semibold text-white transition hover:bg-[#dcba83] hover:text-[#0f2140] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{inStock ? copy.card.addToCart : copy.card.outOfStock}</span>
            </button>
          </div>
        </div>

        {/* Metadata, Critic Scores & Pricing */}
        <div className="sku-copy flex min-w-0 flex-1 flex-col justify-between p-4 text-center">
          <div>
            <p className="text-xs font-semibold tracking-[0.06em] text-[#7c6131]">
              {[product.origin_label, product.brand].filter(Boolean).join(" · ")}
            </p>
            <h3 className="mt-1.5 line-clamp-2 font-serif text-base font-semibold leading-snug text-[#0f2140]">
              <Link
                href={`/${locale}/products/${product.slug}`}
                className="transition hover:text-[#1e3872]"
              >
                {product.title}
              </Link>
            </h3>
            <p className="mt-1 line-clamp-1 text-xs text-slate-600">
              {[product.packaging_label, product.vitola].filter(Boolean).join(" · ")}
              {product.ring_gauge > 0 ? ` · RG ${product.ring_gauge}` : ""}
            </p>
            {product.aficionado_score > 0 || product.journal_score > 0 ? (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                {product.aficionado_score > 0 ? (
                  <span className="rounded-md bg-[#4e321b]/10 px-2 py-0.5 text-xs font-semibold text-[#4e321b] tabular-nums">
                    {copy.card.aficionadoShort} {product.aficionado_score}
                  </span>
                ) : null}
                {product.journal_score > 0 ? (
                  <span className="rounded-md bg-[#a61d4c]/10 px-2 py-0.5 text-xs font-semibold text-[#a61d4c] tabular-nums">
                    {copy.card.journalShort} {product.journal_score}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="sku-prices mt-3.5 border-t border-[#f0ece3] pt-3 tabular-nums">
            <div className="flex flex-wrap items-baseline justify-center gap-2">
              {product.compare_at_price_minor > product.sale_price_minor ? (
                <span className="text-xs text-slate-600 line-through">
                  {formatMinorAmount(product.compare_at_price_minor, product.currency, locale)}
                </span>
              ) : null}
              <span className="text-base font-bold text-[#0f2140]">
                {formatMinorAmount(product.sale_price_minor, product.currency, locale)}
              </span>
            </div>
          </div>
        </div>
      </article>

      {quickMounted ? (
        <QuickViewModal product={product} open={quickOpen} onClose={() => setQuickOpen(false)} />
      ) : null}
    </>
  );
}
