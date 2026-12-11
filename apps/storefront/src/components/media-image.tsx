import Image, { type ImageProps } from "next/image";
import { servesOriginalMedia } from "../lib/media";

/** Retains direct support for legacy image hosts alongside the configured image CDN. */
export function MediaImage({
  src,
  alt,
  ...props
}: Omit<ImageProps, "src" | "unoptimized"> & { src: string }) {
  return <Image {...props} src={src} alt={alt} unoptimized={servesOriginalMedia(src)} />;
}
