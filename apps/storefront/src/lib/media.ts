import { mediaObjectUrl } from "@repo/api-client/media";

const FALLBACK_MEDIA_PATH = "/media/brand/cigar-wharf-logo.png";

export function resolveMediaUrl(objectKey: string): string {
  return (
    mediaObjectUrl(objectKey, process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL) || FALLBACK_MEDIA_PATH
  );
}

/** Serve vectors and local MinIO assets directly. */
export function servesOriginalMedia(src: string): boolean {
  if (/\.svg(?:[?#]|$)/i.test(src)) return true;
  if (!/^https?:\/\//i.test(src)) return false;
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
