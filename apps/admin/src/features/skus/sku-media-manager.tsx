import { toast } from "@repo/liquid-glass";
import { FileDropzone } from "@repo/ui";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { type ReactElement, useState } from "react";
import { resolveAdminMediaUrl, uploadAdminMediaImage, validateMediaFile } from "../../lib/media";

/** Handles MinIO/R2 presigned drag-and-drop image upload and gallery ordering for cigar SKUs. */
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
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = async (file: File): Promise<void> => {
    const validationErr = validateMediaFile(file);
    if (validationErr === "type") {
      const msg = "仅支持 JPEG、PNG、WebP 或 AVIF 格式图片";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    if (validationErr === "size") {
      const msg = "单张图片不能超过 5 MB";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadAdminMediaImage(file, "sku");
      onChangeImageKey(uploaded.objectKey);
      if (!galleryKeys.includes(uploaded.objectKey)) {
        onChangeGalleryKeys([uploaded.objectKey, ...galleryKeys]);
      }
      if (onUploadedDimensions && uploaded.width > 0 && uploaded.height > 0) {
        onUploadedDimensions(uploaded.width, uploaded.height);
      }
      toast.success("SKU 图片已上传", {
        description: uploaded.objectKey,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "上传失败";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3 rounded border border-[#e2ddd2] bg-[#faf8f4] p-3.5 text-xs">
      <div className="flex items-center gap-1.5 font-bold text-[#0f2140]">
        <ImagePlus className="h-4 w-4 text-[#dcba83]" aria-hidden="true" />
        <span>MinIO / R2 SKU 媒体图库</span>
      </div>

      <FileDropzone
        accept="image/jpeg,image/png,image/webp,image/avif"
        busy={uploading}
        busyLabel="正在上传至 MinIO / R2…"
        title="拖拽或点击上传 SKU 图片至 MinIO / R2"
        subtitle="支持 JPEG / PNG / WebP / AVIF，单张 ≤ 5 MB"
        icon={<Upload className="h-4 w-4" aria-hidden="true" />}
        onFileSelect={handleFileUpload}
      />

      {errorMsg ? <p className="text-[11px] font-semibold text-[#ab0000]">{errorMsg}</p> : null}

      <div className="flex items-center gap-3">
        {imageKey ? (
          <img
            src={resolveAdminMediaUrl(imageKey)}
            alt={imageKey}
            className="h-14 w-14 rounded border border-[#d4cec0] bg-white object-contain p-1"
          />
        ) : null}
        <input
          value={imageKey}
          onChange={(event) => onChangeImageKey(event.target.value)}
          placeholder="products/cohiba-siglo-vi.svg or uploads/..."
          className="flex-1 rounded border border-[#d4cec0] bg-white px-2.5 py-1.5 text-xs"
        />
      </div>

      {galleryKeys.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {galleryKeys.map((key) => (
            <span
              key={key}
              className="inline-flex items-center gap-1 rounded border border-[#d4cec0] bg-white px-2 py-1 text-[10px]"
            >
              <span className="max-w-36 truncate">{key}</span>
              <button
                type="button"
                aria-label={`Remove ${key}`}
                onClick={() => onChangeGalleryKeys(galleryKeys.filter((item) => item !== key))}
                className="text-slate-400 hover:text-[#ab0000]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
