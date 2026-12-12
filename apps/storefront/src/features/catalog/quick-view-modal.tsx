"use client";

import { Button, formatMinorAmount, Modal, Skeleton } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { MediaImage } from "@/components/media-image";
import { getDictionary } from "../../i18n/config";
import { unavailableCopy } from "../../i18n/unavailable";
import { fetchProductDetail, type ProductCardDTO } from "../../lib/api";
import { formatTenths, resolveMediaUrl } from "../../lib/media";
import { useCart } from "../cart/cart-context";

/** Interactive quick-view modal with loading skeleton, unified rounded-xl surfaces, and live SKU details. */
export function QuickViewModal({
  product,
  open,
  onClose,
}: {
  product: ProductCardDTO;
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const { locale, currency, addItem, remainingQuantity } = useCart();
  const copy = getDictionary(locale);

  const detailQuery = useQuery({
    enabled: open,
    retry: 1,
    queryKey: ["quick-view", product.slug, locale, currency],
    queryFn: () => fetchProductDetail(product.slug, locale, currency),
  });

  const activeSku = detailQuery.data?.sku;
  const priceMinor = activeSku?.sale_price_minor ?? product.sale_price_minor;
  const compareAtMinor = activeSku?.compare_at_price_minor ?? product.compare_at_price_minor;
  const displayCurrency = activeSku?.currency ?? product.currency;
  const imageKey = activeSku?.image_key || product.primary_image_key;
  const inStock = activeSku ? activeSku.available_stock > 0 : product.total_available_stock > 0;

  const handleAdd = (): void => {
    const skuId = activeSku?.id ?? product.sku_id;
    addItem({
      availableStock: activeSku?.available_stock ?? product.total_available_stock,
      skuId,
      bundleQty: 1,
      quantity: 1,
      productSlug: product.slug,
      title: product.title,
      packagingLabel: activeSku?.packaging_label ?? product.packaging_label,
      imageKey,
      sticksCount: activeSku?.sticks_count ?? product.sticks_count,
    });
    onClose();
  };

  return (
    <Modal open={open} label={product.title} onClose={onClose}>
      <div className="sku-sheet kc-modal-surface relative grid w-full max-w-3xl overflow-hidden rounded-2xl border border-[#e5e1d8] bg-white shadow-2xl md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="kc-pressable absolute right-3.5 top-3.5 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#e5e1d8] bg-white/95 text-[#0f2140] shadow-xs hover:bg-[#dcba83]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="sku-sheet-photo flex items-center justify-center bg-[#f8f7f4] p-6">
          <MediaImage
            width={320}
            height={320}
            sizes="288px"
            key={imageKey}
            src={resolveMediaUrl(imageKey)}
            alt={product.title}
            className="kc-crossfade max-h-72 w-auto object-contain"
          />
        </div>

        <div className="sku-sheet-copy flex min-w-0 flex-col justify-between wrap-anywhere p-6">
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
                {[
                  product.vitola,
                  product.ring_gauge > 0 ? `RG ${product.ring_gauge}` : "",
                  product.aficionado_score > 0
                    ? `${copy.card.aficionadoShort} ${product.aficionado_score}`
                    : "",
                  product.journal_score > 0
                    ? `${copy.card.journalShort} ${product.journal_score}`
                    : "",
                  product.length_mm > 0 && product.diameter_tenths_mm > 0
                    ? `${product.length_mm}mm × ${formatTenths(product.diameter_tenths_mm)}mm`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5 tabular-nums">
              <span className="text-xl font-bold text-[#0f2140]">
                {formatMinorAmount(priceMinor, displayCurrency, locale)}
              </span>
              {compareAtMinor > priceMinor ? (
                <span className="text-xs text-slate-600 line-through">
                  {formatMinorAmount(compareAtMinor, displayCurrency, locale)}
                </span>
              ) : null}
            </div>

            {detailQuery.isError ? (
              <div className="mt-4 text-sm" role="alert">
                <p>{unavailableCopy[locale].message}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-2"
                  onClick={() => void detailQuery.refetch()}
                >
                  {unavailableCopy[locale].retry}
                </Button>
              </div>
            ) : detailQuery.data === null ? (
              <p className="mt-4 text-sm" role="status">
                {unavailableCopy[locale].removed}
              </p>
            ) : detailQuery.isPending ? (
              <div className="mt-4 space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <div className="flex gap-2">
                  <Skeleton className="h-9 w-28 rounded-lg" />
                  <Skeleton className="h-9 w-28 rounded-lg" />
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm">
                {[activeSku?.packaging_label || product.packaging_label, activeSku?.sku_code]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          <div className="sku-sheet-actions mt-6 flex flex-col gap-2">
            <Button
              disabled={
                !activeSku ||
                detailQuery.isError ||
                remainingQuantity(
                  activeSku?.id ?? product.sku_id,
                  1,
                  activeSku?.available_stock ?? product.total_available_stock,
                ) === 0
              }
              onClick={handleAdd}
              className="w-full"
            >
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
