"use client";

import { Button, formatMinorAmount, Modal, Skeleton } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useEffect, useState } from "react";
import { getDictionary } from "../../i18n/config";
import { fetchProductDetail, type ProductCardDTO } from "../../lib/api";
import { formatTenths, resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { StrengthDots } from "./strength-dots";

/** Interactive quick-view modal with loading skeleton, unified rounded-xl surfaces, and SKU switcher. */
export function QuickViewModal({
  product,
  open,
  onClose,
}: {
  product: ProductCardDTO;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const { locale, currency, addItem } = useCart();
  const copy = getDictionary(locale);

  const detailQuery = useQuery({
    enabled: open,
    queryKey: ["quick-view", product.slug, locale, currency],
    queryFn: () => fetchProductDetail(product.slug, locale, currency),
  });

  const skus = detailQuery.data?.skus ?? [];
  const defaultSku = skus.find((sku) => sku.is_default) ?? skus[0];
  const [selectedSkuId, setSelectedSkuId] = useState<number>(product.default_sku_id);

  useEffect(() => {
    if (defaultSku) {
      setSelectedSkuId(defaultSku.id);
    }
  }, [defaultSku]);

  const activeSku = skus.find((sku) => sku.id === selectedSkuId) ?? defaultSku;
  const priceMinor = activeSku?.sale_price_minor ?? product.sale_price_minor;
  const compareAtMinor = activeSku?.compare_at_price_minor ?? product.compare_at_price_minor;
  const displayCurrency = activeSku?.currency ?? product.currency;
  const imageKey = activeSku?.image_key || product.primary_image_key;
  const inStock = activeSku ? activeSku.available_stock > 0 : product.total_available_stock > 0;

  const handleAdd = (): void => {
    const skuId = activeSku?.id ?? product.default_sku_id;
    addItem({
      skuId,
      bundleQty: 1,
      quantity: 1,
      productSlug: product.slug,
      title: product.title,
      packagingLabel: activeSku?.packaging_label ?? product.vitola,
      imageKey,
      sticksCount: activeSku?.sticks_count ?? product.sticks_count,
    });
    onClose();
  };

  return (
    <Modal open={open} label={product.title} onClose={onClose}>
      <div className="kc-modal-surface relative grid w-full max-w-3xl overflow-hidden rounded-2xl border border-[#e5e1d8] bg-white shadow-2xl md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="kc-pressable absolute right-3.5 top-3.5 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#e5e1d8] bg-white/95 text-[#0f2140] shadow-xs hover:bg-[#dcba83]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center justify-center bg-[#f8f7f4] p-6">
          <img
            key={imageKey}
            src={resolveMediaUrl(imageKey)}
            alt={product.title}
            className="kc-crossfade max-h-72 w-auto object-contain"
          />
        </div>

        <div className="flex flex-col justify-between p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#7c6131]">
              {product.brand} · {product.origin_label}
            </p>
            <h3 className="mt-1.5 font-serif text-xl font-semibold text-[#0f2140]">
              {product.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {detailQuery.data?.short_description ?? product.short_description}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>
                {product.vitola} · {product.length_mm}mm ×{" "}
                {formatTenths(product.diameter_tenths_mm)}mm
              </span>
              {product.strength_level > 0 ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>{copy.card.strengthLabel}:</span>
                  <StrengthDots level={product.strength_level} label={copy.card.strengthLabel} />
                </span>
              ) : null}
            </div>

            <div className="mt-4 flex items-baseline gap-2.5 tabular-nums">
              <span className="text-xl font-bold text-[#0f2140]">
                {formatMinorAmount(priceMinor, displayCurrency, locale)}
              </span>
              {compareAtMinor > priceMinor ? (
                <span className="text-xs text-slate-600 line-through">
                  {formatMinorAmount(compareAtMinor, displayCurrency, locale)}
                </span>
              ) : null}
            </div>

            {detailQuery.isPending ? (
              <div className="mt-4 space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <div className="flex gap-2">
                  <Skeleton className="h-9 w-28 rounded-lg" />
                  <Skeleton className="h-9 w-28 rounded-lg" />
                </div>
              </div>
            ) : skus.length > 0 ? (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold tracking-wider text-[#0f2140]">
                  {copy.pdp.selectPackaging}
                </p>
                <div className="flex flex-wrap gap-2">
                  {skus.map((sku) => {
                    const selected = sku.id === (activeSku?.id ?? product.default_sku_id);
                    return (
                      <button
                        key={sku.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedSkuId(sku.id)}
                        className={`kc-pressable min-h-9 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition ${
                          selected
                            ? "border-[#0f2140] bg-[#0f2140] text-[#dcba83]"
                            : "border-[#d8d3c8] bg-white text-[#0f2140] hover:border-[#0f2140]"
                        }`}
                      >
                        {sku.packaging_label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <Button disabled={!inStock} onClick={handleAdd} className="w-full">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{inStock ? copy.card.addToCart : copy.card.outOfStock}</span>
            </Button>
            <Link
              href={`/${locale}/products/${product.slug}`}
              onClick={onClose}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#d8d3c8] text-sm font-semibold text-[#1e3872] transition hover:border-[#1e3872] hover:bg-[#faf8f4]"
            >
              {copy.card.viewDetails}
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}
