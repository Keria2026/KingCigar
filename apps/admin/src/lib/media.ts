import type { components } from "@repo/api-client";
import { adminApiClient, STOREFRONT_BASE_URL } from "./api";

const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MEDIA_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

const RAW_CDN_BASE =
  import.meta.env.VITE_MEDIA_CDN_BASE_URL ?? "http://localhost:19000/king-cigar-media";

/** Base CDN/MinIO URL used to preview uploaded catalog object keys. */
const ADMIN_MEDIA_CDN_BASE_URL = RAW_CDN_BASE.replace(/\/+$/, "");

/** Resolves either an uploaded R2/MinIO object_key or a static storefront /media SVG asset. */
export function resolveAdminMediaUrl(objectKey: string): string {
  const cleaned = objectKey.trim().replace(/^\/+/, "");
  if (cleaned === "") {
    return "";
  }
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  if (cleaned.startsWith("uploads/")) {
    return `${ADMIN_MEDIA_CDN_BASE_URL}/${cleaned}`;
  }
  return `${STOREFRONT_BASE_URL}/media/${cleaned}`;
}

/** Validates MIME whitelist and size limit before requesting a presigned PUT URL. */
export function validateMediaFile(file: File): "type" | "size" | null {
  if (!ALLOWED_MEDIA_MIME_TYPES.includes(file.type as (typeof ALLOWED_MEDIA_MIME_TYPES)[number])) {
    return "type";
  }
  if (file.size <= 0 || file.size > MAX_MEDIA_UPLOAD_BYTES) {
    return "size";
  }
  return null;
}

/** Reads natural pixel dimensions of a local browser File without persisting blob URLs. */
async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => {
        resolve({
          width: img.naturalWidth > 0 ? img.naturalWidth : 800,
          height: img.naturalHeight > 0 ? img.naturalHeight : 800,
        });
      };
      img.onerror = () => {
        resolve({ width: 0, height: 0 });
      };
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface UploadedMediaResult {
  objectKey: string;
  publicUrl: string;
  width: number;
  height: number;
}

/** Uploads a validated image directly to S3/R2/MinIO via backend presigned URL and registers metadata. */
export async function uploadAdminMediaImage(
  file: File,
  scope: components["schemas"]["PresignInput"]["scope"] = "sku",
): Promise<UploadedMediaResult> {
  const dimensions = await readImageDimensions(file);

  const presignRes = await adminApiClient.POST("/v1/admin/media/presign", {
    body: {
      content_type: file.type,
      size_bytes: file.size,
      scope,
    },
  });
  if (presignRes.error !== undefined || presignRes.data === undefined) {
    throw new Error(presignRes.error?.detail ?? "Failed to request upload URL");
  }

  const presign = presignRes.data;
  const uploadResponse = await fetch(presign.upload_url, {
    method: presign.method,
    headers: presign.required_headers,
    body: file,
  });
  if (!uploadResponse.ok) {
    throw new Error(`Object storage upload failed (${uploadResponse.status})`);
  }

  const completeRes = await adminApiClient.POST("/v1/admin/media/complete", {
    body: {
      object_key: presign.object_key,
      width: dimensions.width,
      height: dimensions.height,
    },
  });
  if (completeRes.error !== undefined || completeRes.data === undefined) {
    throw new Error(completeRes.error?.detail ?? "Failed to verify uploaded media");
  }

  return {
    objectKey: completeRes.data.object_key,
    publicUrl: completeRes.data.public_url,
    width: completeRes.data.width,
    height: completeRes.data.height,
  };
}
