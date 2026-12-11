const DEFAULT_MEDIA_CDN_BASE = "http://localhost:19000/king-cigar-media";
const FALLBACK_MEDIA_PATH = "/media/brand/cigar-wharf-logo.png";

function getMediaCdnBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL ?? DEFAULT_MEDIA_CDN_BASE;
  return raw.replace(/\/+$/, "");
}

/** Resolves a database object_key onto uploaded MinIO/R2 CDN storage or static /media SVGs. */
export function resolveMediaUrl(objectKey: string): string {
  const cleaned = objectKey.trim().replace(/^\/+/, "");
  if (cleaned === "") {
    return FALLBACK_MEDIA_PATH;
  }
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  if (cleaned.startsWith("uploads/")) {
    return `${getMediaCdnBaseUrl()}/${cleaned}`;
  }
  return `/media/${cleaned}`;
}

/** Vectors and external legacy media keep their original URLs. Local MinIO serves originals in all modes. */
export function servesOriginalMedia(src: string): boolean {
  if (/\.svg(?:[?#]|$)/i.test(src)) return true;
  if (!/^https?:\/\//i.test(src)) return false;
  if (!src.startsWith(`${getMediaCdnBaseUrl()}/`)) return true;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(src).hostname);
}

/** Resolves a full HTTP(S) media URL suitable for Schema.org JSON-LD and OpenGraph metadata. */
export function resolveAbsoluteMediaUrl(objectKey: string, siteUrl: string): string {
  const resolved = resolveMediaUrl(objectKey);
  if (resolved.startsWith("http://") || resolved.startsWith("https://")) {
    return resolved;
  }
  return `${siteUrl.replace(/\/+$/, "")}${resolved}`;
}

/** Formats integer tenth values (e.g. ratingTenths 49 -> "4.9", diameterTenthsMm 198 -> "19.8"). */
export function formatTenths(tenths: number): string {
  return (tenths / 10).toFixed(1);
}
