import { resolve } from "node:path";
import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

function buildMediaRemotePatterns(): RemotePattern[] {
  const patterns: RemotePattern[] = [];
  const rawCdn =
    process.env.NEXT_PUBLIC_MEDIA_CDN_BASE_URL ?? "http://localhost:19000/king-cigar-media";

  try {
    const parsed = new URL(rawCdn);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      const protocol = parsed.protocol === "https:" ? "https" : "http";
      const basePath = parsed.pathname.replace(/\/+$/, "");
      patterns.push({
        protocol,
        hostname: parsed.hostname,
        port: parsed.port,
        pathname: `${basePath}/**`,
      });
    }
  } catch {
    // Fallback below covers local development MinIO.
  }

  if (process.env.NODE_ENV !== "production" && patterns.length === 0) {
    patterns.push({
      protocol: "http",
      hostname: "localhost",
      port: "19000",
      pathname: "/king-cigar-media/**",
    });
  }

  return patterns;
}

const nextConfig: NextConfig = {
  ...(process.env.NEXT_STANDALONE === "1" && {
    output: "standalone",
    outputFileTracingRoot: resolve(import.meta.dirname, "../.."),
  }),
  transpilePackages: ["@repo/api-client", "@repo/ui", "@repo/liquid-glass"],
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: true,
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: buildMediaRemotePatterns(),
  },
};

export default nextConfig;
