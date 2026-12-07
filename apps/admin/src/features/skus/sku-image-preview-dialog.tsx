import { toast } from "@repo/liquid-glass";
import { Button } from "@repo/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ImagePlus, Star } from "lucide-react";
import { type ReactElement, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { resolveAdminMediaUrl } from "../../lib/media";
import { useAdminLang } from "../layout/admin-shell";
import { requireSuccess } from "../operations/action-form";
import { buildOrderedSkuImages } from "./sku-media-manager";

/** Shared full-size SKU image preview lightbox with gallery switcher and 1-click primary image persistence. */
export function SkuImagePreviewDialog({
  sku,
  onClose,
  onUpdated,
  onManageGallery,
}: {
  sku: SKUItem | null;
  onClose: () => void;
  onUpdated: (nextSku: SKUItem) => void;
  onManageGallery: (targetSku: SKUItem) => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const queryClient = useQueryClient();
  const [previewIndex, setPreviewIndex] = useState(0);

  const setPrimaryImageMutation = useMutation({
    mutationFn: async ({ target, nextImageKey }: { target: SKUItem; nextImageKey: string }) => {
      const nextGallery = buildOrderedSkuImages(nextImageKey, [
        target.image_key,
        ...target.gallery_image_keys,
        target.product_image_key,
      ]);
      const res = await adminApiClient.PATCH("/v1/admin/skus/{id}", {
        params: { path: { id: target.id }, query: { locale: lang } },
        body: {
          sku_code: target.sku_code,
          barcode: target.barcode,
          packaging_code: target.packaging_code,
          sticks_count: target.sticks_count,
          packaging_label_zh: target.packaging_label_zh,
          packaging_label_en: target.packaging_label_en,
          base_price_chf_cents: target.base_price_chf_cents,
          compare_at_chf_cents: target.compare_at_chf_cents,
          cost_chf_cents: target.cost_chf_cents,
          available_stock: target.available_stock,
          low_stock_threshold: target.low_stock_threshold,
          weight_grams: target.weight_grams,
          image_key: nextImageKey,
          gallery_image_keys: nextGallery,
          image_width: target.image_width || 800,
          image_height: target.image_height || 800,
          is_default: target.is_default,
          is_active: target.is_active,
        },
      });
      requireSuccess(res);
      return res.data;
    },
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-skus"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
        queryClient.invalidateQueries({ queryKey: ["operations", "catalog"] }),
      ]);
      if (updated) {
        onUpdated(updated);
        setPreviewIndex(0);
      }
      toast.success(zh ? "SKU 主图已更新" : "SKU primary image updated");
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : zh ? "设置主图失败" : "Failed to update primary image",
      );
    },
  });

  const images = sku
    ? buildOrderedSkuImages(sku.image_key || sku.product_image_key, [
        ...sku.gallery_image_keys,
        sku.product_image_key,
      ])
    : [];
  const activeKey = images[previewIndex] ?? images[0] ?? "";
  const currentPrimary = sku ? sku.image_key || sku.product_image_key : "";

  return (
    <AdminDialog
      open={sku !== null}
      onClose={onClose}
      size="lg"
      title={
        sku
          ? `${zh ? "SKU 图片预览" : "SKU Images"} · ${sku.sku_code}`
          : zh
            ? "SKU 图片预览"
            : "SKU Images"
      }
    >
      {sku && activeKey ? (
        <div className="space-y-4">
          <div className="relative flex min-h-72 items-center justify-center rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4">
            {images.length > 1 ? (
              <button
                type="button"
                aria-label={zh ? "上一张" : "Previous image"}
                onClick={() =>
                  setPreviewIndex((curr) => (curr - 1 + images.length) % images.length)
                }
                className="absolute left-3 grid size-9 cursor-pointer place-items-center rounded-full border border-[#dfd8ca] bg-white/95 text-[#0f2140] shadow-sm transition hover:bg-white"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            <img
              src={resolveAdminMediaUrl(activeKey)}
              alt={sku.product_title}
              className="max-h-[54vh] w-auto max-w-full rounded-lg object-contain"
            />

            {images.length > 1 ? (
              <button
                type="button"
                aria-label={zh ? "下一张" : "Next image"}
                onClick={() => setPreviewIndex((curr) => (curr + 1) % images.length)}
                className="absolute right-3 grid size-9 cursor-pointer place-items-center rounded-full border border-[#dfd8ca] bg-white/95 text-[#0f2140] shadow-sm transition hover:bg-white"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {images.length > 1 ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {images.map((key, idx) => {
                const isSelected = idx === previewIndex;
                const isMain = key === currentPrimary;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewIndex(idx)}
                    className={`relative h-14 w-14 cursor-pointer overflow-hidden rounded-lg border bg-white p-1 transition ${
                      isSelected
                        ? "border-[#0f2140] ring-2 ring-[#0f2140]/25"
                        : "border-[#dfd8ca] opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={resolveAdminMediaUrl(key)}
                      alt={key}
                      className="h-full w-full object-contain"
                    />
                    {isMain ? (
                      <span className="absolute right-0.5 bottom-0.5 rounded-full bg-[#0f2140] p-0.5 text-[#dcba83]">
                        <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0f2140]">{sku.product_title}</p>
              <p className="truncate font-mono text-xs text-slate-500">{activeKey}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeKey === currentPrimary ? (
                <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#dcba83] bg-[#fdfaf3] px-3 text-xs font-semibold text-[#6a4c28]">
                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>{zh ? "当前为主图" : "Current primary"}</span>
                </span>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={setPrimaryImageMutation.isPending}
                  onClick={() =>
                    setPrimaryImageMutation.mutate({ target: sku, nextImageKey: activeKey })
                  }
                >
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {setPrimaryImageMutation.isPending
                      ? zh
                        ? "保存中…"
                        : "Saving…"
                      : zh
                        ? "设为该 SKU 主图"
                        : "Set as primary"}
                  </span>
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const current = sku;
                  onClose();
                  onManageGallery(current);
                }}
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{zh ? "上传 / 管理图库" : "Manage gallery"}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </AdminDialog>
  );
}
