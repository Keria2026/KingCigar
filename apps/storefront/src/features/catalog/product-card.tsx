"use client";

import { formatMinorAmount } from "@repo/ui";
import { Eye, Heart, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { ProductCardDTO } from "../../lib/api";
import { resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { QuickViewModal } from "./quick-view-modal";

/**
 * 1:1 Mister Cigar product card featuring circular olive discount badges (#7a9c59),
 * Aficionado (#4e321b) / Journal (#a61d4c) rating medallions, quick-view trigger, and integer currency formatting.
 */
export function ProductCard({
  product,
  locale,
}: {
  product: ProductCardDTO;
  locale: StoreLocale;
}): ReactElement {
  const { addItem, isWishlisted, toggleWishlist } = useCart();
  const copy = getDictionary(locale);
  const [quickMounted, setQuickMounted] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  const wishlisted = isWishlisted(product.slug);
  const inStock = product.total_available_stock > 0;
  const imgSrc = resolveMediaUrl(product.primary_image_key);

  return (
    <>
      <article className="group relative flex flex-col justify-between rounded-[3px] border border-[#eae5db] bg-white transition hover:border-[#dcba83] hover:shadow-md">
        {/* Image Frame + Badges */}
        <div className="relative overflow-hidden bg-[#f8f7f4] p-3">
          {/* Top-Left Status Badges */}
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col gap-1.5">
            {product.discount_percent > 0 ? (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7a9c59] text-[11px] font-bold text-white shadow-sm">
                -{product.discount_percent}%
              </span>
            ) : null}
            {product.is_new_arrival ? (
              <span className="rounded-[2px] bg-[#0f2140] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                {copy.card.newBadge}
              </span>
            ) : null}
            {!product.is_new_arrival && product.is_featured ? (
              <span className="rounded-[2px] bg-[#dc7e32] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                {copy.card.hotBadge}
              </span>
            ) : null}
          </div>

          {/* Top-Right Rating Medallions + Wishlist Heart */}
          <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-end gap-1.5">
            <button
              type="button"
              aria-label={`${copy.wishlistLabel}: ${product.title}`}
              aria-pressed={wishlisted}
              onClick={() => toggleWishlist(product.slug)}
              className={`rounded-full p-1.5 shadow-sm transition ${
                wishlisted
                  ? "bg-[#ab0000] text-white"
                  : "bg-white/90 text-[#0f2140] hover:text-[#ab0000]"
              }`}
            >
              <Heart
                className="h-3.5 w-3.5"
                fill={wishlisted ? "currentColor" : "none"}
                aria-hidden="true"
              />
            </button>

            {product.aficionado_score > 0 ? (
              <span className="rounded bg-[#4e321b] px-1.5 py-0.5 text-[10px] font-bold text-[#f4dcb0] shadow-sm">
                {copy.card.aficionadoShort} {product.aficionado_score}
              </span>
            ) : null}
            {product.journal_score > 0 ? (
              <span className="rounded bg-[#a61d4c] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                {copy.card.journalShort} {product.journal_score}
              </span>
            ) : null}
          </div>

          <Link
            href={`/${locale}/products/${product.slug}`}
            className="block aspect-square overflow-hidden"
          >
            <img
              src={imgSrc}
              alt={product.title}
              width={400}
              height={400}
              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
            />
          </Link>

          {/* Hover Action Bar */}
          <div className="mt-2 grid grid-cols-2 gap-1.5 opacity-95 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
            <button
              type="button"
              onClick={() => {
                setQuickMounted(true);
                setQuickOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1 rounded-[2px] border border-[#d9d4c9] bg-white py-1.5 text-[11px] font-semibold text-[#0f2140] hover:border-[#0f2140]"
            >
              <Eye className="h-3 w-3" aria-hidden="true" />
              <span>{copy.card.quickView}</span>
            </button>
            <button
              type="button"
              disabled={!inStock}
              onClick={() =>
                addItem({
                  skuId: product.default_sku_id,
                  bundleQty: 1,
                  quantity: 1,
                  productSlug: product.slug,
                  title: product.title,
                  packagingLabel: product.vitola,
                  imageKey: product.primary_image_key,
                  sticksCount: product.sticks_count,
                })
              }
              className="inline-flex items-center justify-center gap-1 rounded-[2px] bg-[#19263f] py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#dcba83] hover:text-[#0f2140] disabled:opacity-45"
            >
              <ShoppingBag className="h-3 w-3" aria-hidden="true" />
              <span>{inStock ? copy.card.addToCart : copy.card.outOfStock}</span>
            </button>
          </div>
        </div>

        {/* Metadata & Pricing */}
        <div className="flex flex-1 flex-col justify-between p-3.5 text-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a8274]">
              {product.origin_label} · {product.brand}
            </p>
            <h3 className="mt-1 line-clamp-2 font-serif text-[15px] font-semibold leading-snug text-[#0f2140]">
              <Link
                href={`/${locale}/products/${product.slug}`}
                className="transition hover:text-[#1e3872]"
              >
                {product.title}
              </Link>
            </h3>
            <p className="mt-1 line-clamp-1 text-[11px] text-[#6d675c]">
              {product.vitola}
              {product.ring_gauge > 0 ? ` · RG ${product.ring_gauge}` : ""}
            </p>
          </div>

          <div className="mt-3 pt-2 border-t border-[#f2efe8]">
            <div className="flex flex-wrap items-baseline justify-center gap-2">
              {product.compare_at_price_minor > product.sale_price_minor ? (
                <span className="text-xs text-slate-400 line-through">
                  {formatMinorAmount(product.compare_at_price_minor, product.currency, locale)}
                </span>
              ) : null}
              <span className="text-sm font-bold text-[#0f2140]">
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
