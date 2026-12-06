"use client";

import { formatMinorAmount } from "@repo/ui";
import { Check, Gift, Heart, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { ProductDetailDTO } from "../../lib/api";
import { useCart } from "../cart/cart-context";

/**
 * Interactive PDP buy box allowing SKU packaging variant selection (box / 3-pack tin / single),
 * multi-unit bundle tier selection, quantity stepping, wishlist bookmarking, and add-to-cart.
 */
export function ProductBuyBox({
  product,
  locale,
}: {
  product: ProductDetailDTO;
  locale: StoreLocale;
}): ReactElement {
  const { addItem, isWishlisted, toggleWishlist } = useCart();
  const copy = getDictionary(locale);

  const defaultSku = product.skus.find((sku) => sku.is_default) ?? product.skus[0];
  const [selectedSkuId, setSelectedSkuId] = useState<number>(defaultSku?.id ?? 0);
  const [selectedBundleQty, setSelectedBundleQty] = useState<number>(1);
  const [quantity, setQuantity] = useState<number>(1);
  const [justAdded, setJustAdded] = useState(false);

  const activeSku =
    product.skus.find((sku) => sku.id === selectedSkuId) ?? defaultSku ?? product.skus[0];

  useEffect(() => {
    if (!activeSku) {
      return;
    }
    const tierExists = activeSku.bundle_tiers.some((t) => t.bundle_qty === selectedBundleQty);
    if (!tierExists) {
      setSelectedBundleQty(activeSku.bundle_tiers[0]?.bundle_qty ?? 1);
    }
  }, [activeSku, selectedBundleQty]);

  if (!activeSku) {
    return (
      <div className="rounded border border-[#e5e1d8] bg-[#f8f7f4] p-5 text-sm text-[#ab0000]">
        {copy.pdp.outOfStock}
      </div>
    );
  }

  const activeTier =
    activeSku.bundle_tiers.find((tier) => tier.bundle_qty === selectedBundleQty) ??
    activeSku.bundle_tiers[0];
  const inStock = activeSku.available_stock > 0;
  const wishlisted = isWishlisted(product.slug);

  const displayTotalMinor = activeTier?.total_price_minor ?? activeSku.sale_price_minor;
  const displayCompareMinor =
    activeTier?.compare_at_total_minor ?? activeSku.compare_at_price_minor;
  const displayCurrency = activeTier?.currency ?? activeSku.currency;

  const handleAddToCart = (): void => {
    if (!inStock) {
      return;
    }
    addItem({
      skuId: activeSku.id,
      bundleQty: activeTier?.bundle_qty ?? 1,
      quantity,
      productSlug: product.slug,
      title: product.title,
      packagingLabel: activeSku.packaging_label,
      imageKey: activeSku.image_key || product.primary_image_key,
      sticksCount: activeSku.sticks_count,
    });
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1800);
  };

  return (
    <div className="rounded-[4px] border border-[#e5e1d8] bg-[#faf8f4] p-5 sm:p-6">
      {/* Live Price Banner */}
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#e8e3d9] pb-4">
        <div className="flex items-baseline gap-3">
          <span className="text-2xl font-bold text-[#0f2140] sm:text-3xl">
            {formatMinorAmount(displayTotalMinor, displayCurrency, locale)}
          </span>
          {displayCompareMinor > displayTotalMinor ? (
            <span className="text-sm text-slate-400 line-through">
              {formatMinorAmount(displayCompareMinor, displayCurrency, locale)}
            </span>
          ) : null}
          {activeSku.discount_percent > 0 ? (
            <span className="rounded bg-[#7a9c59] px-2 py-0.5 text-xs font-bold text-white">
              -{activeSku.discount_percent}%
            </span>
          ) : null}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-bold ${
            inStock ? "bg-[#eef4e7] text-[#4e722d]" : "bg-[#fdecec] text-[#ab0000]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${inStock ? "bg-[#7a9c59]" : "bg-[#ab0000]"}`}
          />
          {inStock ? `${copy.pdp.inStock} (${activeSku.available_stock})` : copy.pdp.outOfStock}
        </span>
      </div>

      {/* Packaging SKU Switcher */}
      <div className="mt-5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#0f2140]">
          {copy.pdp.selectPackaging}
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {product.skus.map((sku) => {
            const isSelected = sku.id === activeSku.id;
            return (
              <button
                key={sku.id}
                type="button"
                onClick={() => setSelectedSkuId(sku.id)}
                className={`flex items-center justify-between rounded border px-3.5 py-2.5 text-left transition ${
                  isSelected
                    ? "border-[#0f2140] bg-[#0f2140] text-white shadow-sm"
                    : "border-[#d9d4c9] bg-white text-[#0f2140] hover:border-[#dcba83]"
                }`}
              >
                <div>
                  <p className="text-xs font-bold">{sku.packaging_label}</p>
                  <p className={`text-[11px] ${isSelected ? "text-[#dcba83]" : "text-[#5b5b5b]"}`}>
                    {sku.sku_code} · {sku.sticks_count} {copy.card.sticksUnit}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold ${isSelected ? "text-[#dcba83]" : "text-[#0f2140]"}`}
                >
                  {formatMinorAmount(sku.sale_price_minor, sku.currency, locale)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bundle Tiers */}
      {activeSku.bundle_tiers.length > 1 ? (
        <div className="mt-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#0f2140]">
            {copy.pdp.selectBundleTier}
          </p>
          <div className="space-y-2">
            {activeSku.bundle_tiers.map((tier) => {
              const selected = tier.bundle_qty === selectedBundleQty;
              return (
                <button
                  key={tier.bundle_qty}
                  type="button"
                  onClick={() => setSelectedBundleQty(tier.bundle_qty)}
                  className={`flex w-full items-center justify-between rounded border px-3.5 py-2 text-left text-xs transition ${
                    selected
                      ? "border-[#dcba83] bg-[#fffaf0] ring-1 ring-[#dcba83]"
                      : "border-[#e2ddd2] bg-white hover:border-[#0f2140]"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0f2140]">{tier.label}</span>
                    {tier.is_popular ? (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#dc7e32] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        {copy.pdp.popularTag}
                      </span>
                    ) : null}
                    {tier.includes_free_gift ? (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#0f2140] px-1.5 py-0.5 text-[10px] font-bold text-[#dcba83]">
                        <Gift className="h-2.5 w-2.5" aria-hidden="true" />
                        {copy.pdp.freeGiftTag}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-[#0f2140]">
                      {formatMinorAmount(tier.total_price_minor, tier.currency, locale)}
                    </span>
                    {tier.bundle_saving_minor > 0 ? (
                      <p className="text-[10px] font-semibold text-[#7a9c59]">
                        {copy.pdp.saveBadgePrefix}{" "}
                        {formatMinorAmount(tier.bundle_saving_minor, tier.currency, locale)}
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Quantity & CTA Row */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded border border-[#d6d0c4] bg-white">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="px-3 py-2.5 text-[#0f2140] hover:bg-[#f8f7f4]"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-9 text-center text-sm font-bold text-[#0f2140]">{quantity}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQuantity((q) => q + 1)}
            className="px-3 py-2.5 text-[#0f2140] hover:bg-[#f8f7f4]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          disabled={!inStock}
          onClick={handleAddToCart}
          className="mc-btn-primary flex-1 gap-2 px-6 py-3 text-xs uppercase sm:text-sm disabled:opacity-45"
        >
          {justAdded ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{copy.pdp.addedFeedback}</span>
            </>
          ) : (
            <>
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{inStock ? copy.pdp.addToCart : copy.pdp.outOfStock}</span>
            </>
          )}
        </button>

        <button
          type="button"
          aria-pressed={wishlisted}
          aria-label={copy.wishlistLabel}
          onClick={() => toggleWishlist(product.slug)}
          className={`inline-flex items-center justify-center rounded border px-3.5 py-3 transition ${
            wishlisted
              ? "border-[#ab0000] bg-[#ab0000] text-white"
              : "border-[#d6d0c4] bg-white text-[#0f2140] hover:border-[#ab0000] hover:text-[#ab0000]"
          }`}
        >
          <Heart
            className="h-4 w-4"
            fill={wishlisted ? "currentColor" : "none"}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Humidity & Haitao Reservation Guarantee */}
      <div className="mt-5 space-y-2 border-t border-[#e8e3d9] pt-4 text-xs text-[#5b5b5b]">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7a9c59]" aria-hidden="true" />
          <span>{copy.pdp.humidityGuarantee}</span>
        </p>
        <p className="text-[11px] text-[#7a7365]">{copy.pdp.haitaoDispatchNote}</p>
      </div>
    </div>
  );
}
