"use client";

import { GlassActionButton, GlassTabs } from "@repo/liquid-glass";
import { formatMinorAmount } from "@repo/ui";
import { Gift, Heart, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { ProductDetailDTO } from "../../lib/api";
import { useCart } from "../cart/cart-context";

/**
 * Interactive PDP buy box with cohesive rounded-xl packaging selection, single-row GlassTabs
 * bundle rail, stock-capped quantity stepper, and rounded-xl GlassActionButton CTA.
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

  const activeSku =
    product.skus.find((sku) => sku.id === selectedSkuId) ?? defaultSku ?? product.skus[0];

  const activeTier =
    activeSku?.bundle_tiers.find((tier) => tier.bundle_qty === selectedBundleQty) ??
    activeSku?.bundle_tiers[0];
  const unitsPerBundle = Math.max(1, activeTier?.bundle_qty ?? 1);
  const maxOrderableBundles = activeSku
    ? Math.max(1, Math.floor(activeSku.available_stock / unitsPerBundle))
    : 1;

  useEffect(() => {
    if (!activeSku) {
      return;
    }
    const tierExists = activeSku.bundle_tiers.some((t) => t.bundle_qty === selectedBundleQty);
    if (!tierExists) {
      setSelectedBundleQty(activeSku.bundle_tiers[0]?.bundle_qty ?? 1);
    }
  }, [activeSku, selectedBundleQty]);

  useEffect(() => {
    setQuantity((prev) => Math.min(Math.max(1, prev), maxOrderableBundles));
  }, [maxOrderableBundles]);

  if (!activeSku) {
    return (
      <div className="rounded-xl border border-[#e5e1d8] bg-[#f8f7f4] p-5 text-sm text-[#ab0000]">
        {copy.pdp.outOfStock}
      </div>
    );
  }

  const inStock = activeSku.available_stock >= unitsPerBundle;
  const wishlisted = isWishlisted(product.slug);

  const displayTotalMinor = activeTier?.total_price_minor ?? activeSku.sale_price_minor;
  const displayCompareMinor =
    activeTier?.compare_at_total_minor ?? activeSku.compare_at_price_minor;
  const displayCurrency = activeTier?.currency ?? activeSku.currency;

  const handleAddToCart = async (): Promise<void> => {
    if (!inStock) {
      throw new Error(copy.pdp.outOfStock);
    }
    addItem({
      skuId: activeSku.id,
      bundleQty: unitsPerBundle,
      quantity,
      productSlug: product.slug,
      title: product.title,
      packagingLabel: activeSku.packaging_label,
      imageKey: activeSku.image_key || product.primary_image_key,
      sticksCount: activeSku.sticks_count,
    });
    await new Promise<void>((resolve) => window.setTimeout(resolve, 160));
  };

  return (
    <div className="rounded-2xl border border-[#e5e1d8] bg-[#faf8f4] p-5 sm:p-6">
      {/* Live Price Banner */}
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#e8e3d9] pb-4">
        <div className="flex items-baseline gap-3 tabular-nums">
          <span className="text-2xl font-bold text-[#0f2140] sm:text-3xl">
            {formatMinorAmount(displayTotalMinor, displayCurrency, locale)}
          </span>
          {displayCompareMinor > displayTotalMinor ? (
            <span className="text-sm text-slate-600 line-through">
              {formatMinorAmount(displayCompareMinor, displayCurrency, locale)}
            </span>
          ) : null}
          {activeSku.discount_percent > 0 ? (
            <span className="rounded-full bg-[#5f7d41] px-2.5 py-0.5 text-xs font-bold text-white">
              -{activeSku.discount_percent}%
            </span>
          ) : null}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
            inStock ? "bg-[#eef4e7] text-[#3d5c20]" : "bg-[#fdecec] text-[#ab0000]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${inStock ? "bg-[#5f7d41]" : "bg-[#ab0000]"}`}
          />
          {inStock ? `${copy.pdp.inStock} (${activeSku.available_stock})` : copy.pdp.outOfStock}
        </span>
      </div>

      {/* Packaging SKU Switcher */}
      <div className="mt-5">
        <p className="mb-2.5 text-xs font-bold tracking-wider text-[#0f2140]">
          {copy.pdp.selectPackaging}
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {product.skus.map((sku) => {
            const isSelected = sku.id === activeSku.id;
            return (
              <button
                key={sku.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedSkuId(sku.id)}
                className={`kc-pressable flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                  isSelected
                    ? "border-[#0f2140] bg-[#0f2140] text-white shadow-sm"
                    : "border-[#d9d4c9] bg-white text-[#0f2140] hover:border-[#b8ad99]"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{sku.packaging_label}</p>
                  <p
                    className={`mt-0.5 text-xs ${isSelected ? "text-[#f2ddb0]" : "text-slate-600"}`}
                  >
                    {sku.sku_code} · {sku.sticks_count} {copy.card.sticksUnit}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-sm font-bold tabular-nums ${isSelected ? "text-[#dcba83]" : "text-[#0f2140]"}`}
                >
                  {formatMinorAmount(sku.sale_price_minor, sku.currency, locale)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Single-Row Bundle Tiers with Travelling Liquid Glass Lens (no flex-wrap!) */}
      {activeSku.bundle_tiers.length > 1 ? (
        <div className="mt-5">
          <p className="mb-2.5 text-xs font-bold tracking-wider text-[#0f2140]">
            {copy.pdp.selectBundleTier}
          </p>
          <div className="kc-tabs-rail -mx-3 -my-2 px-3 py-2">
            <GlassTabs
              aria-label={copy.pdp.selectBundleTier}
              size="md"
              value={String(selectedBundleQty)}
              onValueChange={(val) => setSelectedBundleQty(Number(val))}
              highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
              className="w-max min-w-full whitespace-nowrap bg-[#eae4d6]"
              options={activeSku.bundle_tiers.map((tier) => ({
                value: String(tier.bundle_qty),
                label: tier.label,
              }))}
            />
          </div>
          {activeTier ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e0d4] bg-white px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#0f2140]">{activeTier.label}</span>
                {activeTier.is_popular ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#b45b18] px-2 py-0.5 text-xs font-semibold text-white">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {copy.pdp.popularTag}
                  </span>
                ) : null}
                {activeTier.includes_free_gift ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0f2140] px-2 py-0.5 text-xs font-semibold text-[#dcba83]">
                    <Gift className="h-3 w-3" aria-hidden="true" />
                    {copy.pdp.freeGiftTag}
                  </span>
                ) : null}
              </div>
              <div className="flex items-baseline gap-2.5 tabular-nums">
                {activeTier.bundle_saving_minor > 0 ? (
                  <span className="text-xs font-semibold text-[#4e722d]">
                    {copy.pdp.saveBadgePrefix}{" "}
                    {formatMinorAmount(activeTier.bundle_saving_minor, activeTier.currency, locale)}
                  </span>
                ) : null}
                <span className="text-sm font-bold text-[#0f2140]">
                  {formatMinorAmount(activeTier.total_price_minor, activeTier.currency, locale)}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Uniform 48px Height Quantity & Action Row */}
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <div className="inline-flex h-12 items-center overflow-hidden rounded-xl border border-[#d6d0c4] bg-white">
          <button
            type="button"
            disabled={quantity <= 1}
            aria-label="Decrease quantity"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="h-full cursor-pointer px-3.5 text-[#0f2140] transition hover:bg-[#f8f7f4] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="min-w-10 text-center text-sm font-bold text-[#0f2140] tabular-nums">
            {quantity}
          </span>
          <button
            type="button"
            disabled={!inStock || quantity >= maxOrderableBundles}
            aria-label="Increase quantity"
            onClick={() => setQuantity((q) => Math.min(maxOrderableBundles, q + 1))}
            className="h-full cursor-pointer px-3.5 text-[#0f2140] transition hover:bg-[#f8f7f4] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <GlassActionButton
          material="tinted"
          size="lg"
          disabled={!inStock}
          resetAfter={1800}
          resetKey={`${activeSku.id}-${selectedBundleQty}`}
          onAction={handleAddToCart}
          icon={<ShoppingBag className="h-4 w-4" aria-hidden="true" />}
          pendingLabel={
            locale === "zh"
              ? "封装中…"
              : locale === "ja"
                ? "追加中…"
                : locale === "ko"
                  ? "담는 중…"
                  : "Adding…"
          }
          successLabel={copy.pdp.addedFeedback}
          className="flex-1 rounded-xl bg-[#19263f] text-sm font-semibold tracking-wide text-white"
        >
          {inStock ? copy.pdp.addToCart : copy.pdp.outOfStock}
        </GlassActionButton>

        <button
          type="button"
          aria-pressed={wishlisted}
          aria-label={copy.wishlistLabel}
          onClick={() => toggleWishlist(product.slug)}
          className={`kc-pressable inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition ${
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
      <div className="mt-5 space-y-2 border-t border-[#e8e3d9] pt-4 text-xs leading-relaxed text-slate-600">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#5f7d41]" aria-hidden="true" />
          <span>{copy.pdp.humidityGuarantee}</span>
        </p>
        <p className="text-xs text-slate-600">{copy.pdp.haitaoDispatchNote}</p>
      </div>
    </div>
  );
}
