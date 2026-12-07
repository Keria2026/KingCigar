import { toast } from "@repo/liquid-glass";
import { Button, FileDropzone } from "@repo/ui";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Star,
  Trash2,
  Upload,
  ZoomIn,
} from "lucide-react";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { resolveAdminMediaUrl, uploadAdminMediaImage, validateMediaFile } from "../../lib/media";
import { useAdminLang } from "../layout/admin-shell";

/** Deduplicates primary + gallery keys while preserving display order. */
export function buildOrderedSkuImages(
  primaryKey: string,
  galleryKeys: readonly string[],
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const push = (raw: string): void => {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) {
      return;
    }
    seen.add(trimmed);
    ordered.push(trimmed);
  };
  push(primaryKey);
  for (const key of galleryKeys) {
    push(key);
  }
  return ordered;
}

/** Handles MinIO/R2 drag-and-drop upload, visual thumbnail cards, lightbox preview, and 1-click primary image selection. */
export function SkuMediaManager({
  imageKey,
  galleryKeys,
  onChangeImageKey,
  onChangeGalleryKeys,
  onUploadedDimensions,
}: {
  imageKey: string;
  galleryKeys: string[];
  onChangeImageKey: (nextKey: string) => void;
  onChangeGalleryKeys: (nextKeys: string[]) => void;
  onUploadedDimensions?: (width: number, height: number) => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const normalizedPrimary = imageKey.trim();
  const images = useMemo(
    () => buildOrderedSkuImages(normalizedPrimary, galleryKeys),
    [normalizedPrimary, galleryKeys],
  );

  // Keep previewIndex within valid range if images are deleted.
  const activePreviewKey =
    previewIndex !== null && previewIndex >= 0 && previewIndex < images.length
      ? (images[previewIndex] ?? null)
      : null;

  useEffect(() => {
    if (activePreviewKey === null || images.length <= 1) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPreviewIndex((curr) =>
          curr === null ? null : (curr - 1 + images.length) % images.length,
        );
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setPreviewIndex((curr) => (curr === null ? null : (curr + 1) % images.length));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePreviewKey, images.length]);

  const setAsPrimary = (targetKey: string): void => {
    const cleaned = targetKey.trim();
    if (!cleaned) {
      return;
    }
    const nextGallery = buildOrderedSkuImages(cleaned, images);
    onChangeImageKey(cleaned);
    onChangeGalleryKeys(nextGallery);
    toast.success(
      zh ? "已设为主图（保存 SKU 后生效）" : "Set as primary image (save SKU to apply)",
    );
  };

  const removeImage = (targetKey: string): void => {
    const remaining = images.filter((item) => item !== targetKey);
    if (targetKey === normalizedPrimary) {
      onChangeImageKey(remaining[0] ?? "");
    }
    onChangeGalleryKeys(remaining);
    if (previewIndex !== null) {
      if (remaining.length === 0) {
        setPreviewIndex(null);
      } else if (previewIndex >= remaining.length) {
        setPreviewIndex(remaining.length - 1);
      }
    }
  };

  const handleFileUpload = async (file: File): Promise<void> => {
    const validationErr = validateMediaFile(file);
    if (validationErr === "type") {
      const msg = zh
        ? "仅支持 JPEG、PNG、WebP 或 AVIF 格式图片"
        : "Only JPEG, PNG, WebP, or AVIF images are supported";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    if (validationErr === "size") {
      const msg = zh ? "单张图片不能超过 5 MB" : "Maximum file size is 5 MB";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadAdminMediaImage(file, "sku");
      const nextPrimary = normalizedPrimary || uploaded.objectKey;
      const nextGallery = buildOrderedSkuImages(nextPrimary, [...images, uploaded.objectKey]);
      if (!normalizedPrimary) {
        onChangeImageKey(uploaded.objectKey);
      }
      onChangeGalleryKeys(nextGallery);
      if (onUploadedDimensions && uploaded.width > 0 && uploaded.height > 0) {
        onUploadedDimensions(uploaded.width, uploaded.height);
      }
      toast.success(
        normalizedPrimary
          ? zh
            ? "图片已加入图库，可随时预览或设为主图"
            : "Image added to gallery"
          : zh
            ? "SKU 主图已上传"
            : "SKU primary image uploaded",
        { description: uploaded.objectKey },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : zh ? "上传失败" : "Upload failed";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3.5 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-[#0f2140]">
          <ImagePlus className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
          <span>{zh ? "MinIO / R2 SKU 媒体图库" : "MinIO / R2 SKU Media Gallery"}</span>
        </div>
        <span className="text-[11px] text-slate-500">
          {zh
            ? `共 ${images.length} 张 · 点击图片可放大预览或一键设为主图`
            : `${images.length} image(s) · Click to preview or set primary`}
        </span>
      </div>

      <FileDropzone
        accept="image/jpeg,image/png,image/webp,image/avif"
        busy={uploading}
        busyLabel={zh ? "正在上传至 MinIO / R2…" : "Uploading to MinIO / R2…"}
        title={
          zh ? "拖拽或点击上传 SKU 图片至 MinIO / R2" : "Drag & drop or click to upload SKU image"
        }
        subtitle={
          zh ? "支持 JPEG / PNG / WebP / AVIF，单张 ≤ 5 MB" : "JPEG / PNG / WebP / AVIF up to 5 MB"
        }
        icon={<Upload className="h-4 w-4" aria-hidden="true" />}
        onFileSelect={handleFileUpload}
      />

      {errorMsg ? <p className="text-[11px] font-semibold text-[#ab0000]">{errorMsg}</p> : null}

      {images.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((key, idx) => {
            const isPrimary = key === normalizedPrimary;
            return (
              <div
                key={key}
                className={`flex flex-col overflow-hidden rounded-xl border bg-white p-2 transition ${
                  isPrimary
                    ? "border-[#0f2140] ring-2 ring-[#0f2140]/15"
                    : "border-[#dfd8ca] hover:border-[#b9ae98]"
                }`}
              >
                <button
                  type="button"
                  aria-label={`${zh ? "预览图片" : "Preview image"} ${key}`}
                  onClick={() => setPreviewIndex(idx)}
                  className="group relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-[#ece8df] bg-[#f8f7f4] p-2"
                >
                  <img
                    src={resolveAdminMediaUrl(key)}
                    alt={key}
                    className="h-full w-full object-contain transition duration-200 group-hover:scale-105"
                  />
                  {isPrimary ? (
                    <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full bg-[#0f2140] px-2 py-0.5 text-[10px] font-semibold text-[#dcba83] shadow-xs">
                      <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      <span>{zh ? "主图" : "Primary"}</span>
                    </span>
                  ) : null}
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0f2140]/0 opacity-0 transition group-hover:bg-[#0f2140]/20 group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#0f2140] shadow-xs">
                      <ZoomIn className="h-3 w-3" aria-hidden="true" />
                      <span>{zh ? "预览" : "Preview"}</span>
                    </span>
                  </span>
                </button>

                <p className="mt-1.5 truncate font-mono text-[10px] text-slate-500" title={key}>
                  {key.split("/").pop() || key}
                </p>

                <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-[#f0ece3] pt-1.5">
                  {isPrimary ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6a4c28]">
                      <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                      <span>{zh ? "当前主图" : "Primary"}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAsPrimary(key)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#d9d2c5] bg-[#faf8f4] px-2 py-0.5 text-[11px] font-semibold text-[#0f2140] transition hover:border-[#0f2140]/45 hover:bg-[#0f2140] hover:text-[#dcba83]"
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      <span>{zh ? "设为主图" : "Set primary"}</span>
                    </button>
                  )}
                  <div className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={`${zh ? "放大预览" : "Zoom"} ${key}`}
                      title={zh ? "预览大图" : "Preview"}
                      onClick={() => setPreviewIndex(idx)}
                      className="grid size-6 cursor-pointer place-items-center rounded text-slate-500 transition hover:bg-stone-100 hover:text-[#0f2140]"
                    >
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${zh ? "删除图片" : "Remove"} ${key}`}
                      title={zh ? "从图库移除" : "Remove"}
                      onClick={() => removeImage(key)}
                      className="grid size-6 cursor-pointer place-items-center rounded text-slate-400 transition hover:bg-rose-50 hover:text-[#ab0000]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="space-y-1">
        <span className="text-[11px] font-medium text-slate-600">
          {zh ? "当前主图对象 Key（可手动微调）" : "Primary image key"}
        </span>
        <input
          value={imageKey}
          onChange={(event) => onChangeImageKey(event.target.value)}
          placeholder="products/cohiba-siglo-vi.svg or uploads/..."
          className="w-full rounded-lg border border-[#d4cec0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0f2140]"
        />
      </div>

      <AdminDialog
        open={activePreviewKey !== null}
        onClose={() => setPreviewIndex(null)}
        size="xl"
        title={
          activePreviewKey
            ? `${zh ? "图片预览" : "Image Preview"} (${(previewIndex ?? 0) + 1}/${images.length})`
            : zh
              ? "图片预览"
              : "Image Preview"
        }
      >
        {activePreviewKey ? (
          <div className="space-y-4">
            <div className="relative flex min-h-72 items-center justify-center rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4">
              {images.length > 1 ? (
                <button
                  type="button"
                  aria-label={zh ? "上一张" : "Previous image"}
                  onClick={() =>
                    setPreviewIndex((curr) =>
                      curr === null ? null : (curr - 1 + images.length) % images.length,
                    )
                  }
                  className="absolute left-3 grid size-9 cursor-pointer place-items-center rounded-full border border-[#dfd8ca] bg-white/95 text-[#0f2140] shadow-sm transition hover:bg-white"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}

              <img
                src={resolveAdminMediaUrl(activePreviewKey)}
                alt={activePreviewKey}
                className="max-h-[56vh] w-auto max-w-full rounded-lg object-contain"
              />

              {images.length > 1 ? (
                <button
                  type="button"
                  aria-label={zh ? "下一张" : "Next image"}
                  onClick={() =>
                    setPreviewIndex((curr) => (curr === null ? null : (curr + 1) % images.length))
                  }
                  className="absolute right-3 grid size-9 cursor-pointer place-items-center rounded-full border border-[#dfd8ca] bg-white/95 text-[#0f2140] shadow-sm transition hover:bg-white"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {images.length > 1 ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {images.map((key, idx) => {
                  const isCurrent = idx === previewIndex;
                  const isPrimaryThumb = key === normalizedPrimary;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPreviewIndex(idx)}
                      className={`relative h-14 w-14 cursor-pointer overflow-hidden rounded-lg border bg-white p-1 transition ${
                        isCurrent
                          ? "border-[#0f2140] ring-2 ring-[#0f2140]/25"
                          : "border-[#dfd8ca] opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={resolveAdminMediaUrl(key)}
                        alt={key}
                        className="h-full w-full object-contain"
                      />
                      {isPrimaryThumb ? (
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
              <p className="min-w-0 truncate font-mono text-xs text-slate-600">
                {activePreviewKey}
              </p>
              <div className="flex items-center gap-2">
                {activePreviewKey === normalizedPrimary ? (
                  <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#dcba83] bg-[#fdfaf3] px-3 text-xs font-semibold text-[#6a4c28]">
                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{zh ? "当前为主图" : "Current primary"}</span>
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setAsPrimary(activePreviewKey)}
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{zh ? "设为主图" : "Set as primary"}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreviewIndex(null)}
                >
                  {zh ? "关闭" : "Close"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </AdminDialog>
    </div>
  );
}
