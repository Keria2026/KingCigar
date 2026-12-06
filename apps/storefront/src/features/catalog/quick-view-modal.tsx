"use client";

import { formatMinorAmount, Modal } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { type ReactElement, useEffect, useState } from "react";
import { getDictionary } from "../../i18n/config";
import { fetchProductDetail, type ProductCardDTO } from "../../lib/api";
import { formatTenths, resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";
import { StrengthDots } from "./strength-dots";

/** Interactive quick-view modal allowing fast packaging selection without leaving catalog grids. */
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
      <div className="kc-modal-surface relative grid w-full max-w-3xl overflow-hidden rounded border border-[#e5e1d8] bg-white shadow-2xl md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-1.5 text-[#0f2140] shadow hover:bg-[#dcba83]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center justify-center bg-[#f8f7f4] p-6">
          <img
            src={resolveMediaUrl(imageKey)}
            alt={product.title}
            className="max-h-72 w-auto object-contain"
          />
        </div>

        <div className="flex flex-col justify-between p-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#7d7668]">
              {product.brand} · {product.origin_label}
            </p>
            <h3 className="mt-1 font-serif text-xl font-semibold text-[#0f2140]">
              {product.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5b5b5b]">
              {detailQuery.data?.short_description ?? product.short_description}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#5b5b5b]">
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

            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="text-xl font-bold text-[#0f2140]">
                {formatMinorAmount(priceMinor, displayCurrency, locale)}
              </span>
              {compareAtMinor > priceMinor ? (
                <span className="text-xs text-slate-400 line-through">
                  {formatMinorAmount(compareAtMinor, displayCurrency, locale)}
                </span>
              ) : null}
            </div>

            {skus.length > 0 ? (
              <div className="mt-4">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0f2140]">
                  {copy.pdp.selectPackaging}
                </p>
                <div className="flex flex-wrap gap-2">
                  {skus.map((sku) => {
                    const selected = sku.id === (activeSku?.id ?? product.default_sku_id);
                    return (
                      <button
                        key={sku.id}
                        type="button"
                        onClick={() => setSelectedSkuId(sku.id)}
                        className={`rounded border px-2.5 py-1.5 text-xs font-semibold transition ${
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
            <button
              type="button"
              disabled={!inStock}
              onClick={handleAdd}
              className="mc-btn-primary w-full gap-2 py-2.5 text-xs uppercase disabled:opacity-45"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{inStock ? copy.card.addToCart : copy.card.outOfStock}</span>
            </button>
            <Link
              href={`/${locale}/products/${product.slug}`}
              onClick={onClose}
              className="inline-flex items-center justify-center rounded border border-[#d8d3c8] py-2 text-xs font-semibold text-[#1e3872] transition hover:border-[#1e3872]"
            >
              {copy.card.viewDetails}
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}
