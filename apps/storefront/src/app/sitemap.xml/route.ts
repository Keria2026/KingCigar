import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { LOCALES } from "../../i18n/config";
import { fetchProducts } from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";

export const dynamic = "force-dynamic";

const dir = process.env.SITEMAP_CACHE_DIR || join(process.cwd(), ".next", "cache", "sitemaps");
const key = createHash("sha256").update(BRAND_CONFIG.siteUrl).digest("hex");
const lastGood = join(dir, `${key}.xml`);

function entry(path: string, frequency: string, priority: string) {
  const url = `${BRAND_CONFIG.siteUrl}/${path}`
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return `<url><loc>${url}</loc><changefreq>${frequency}</changefreq><priority>${priority}</priority></url>`;
}

async function generate() {
  const catalog = await fetchProducts({ locale: "zh", currency: "HKD" });
  const entries = LOCALES.flatMap((locale) => [
    entry(locale, "daily", locale === "zh" ? "1" : "0.8"),
    entry(`${locale}/shop`, "daily", "0.9"),
    ...catalog.products.map((product) => {
      if (!product.slug) throw Error("Invalid sitemap product");
      return entry(`${locale}/products/${encodeURIComponent(product.slug)}`, "weekly", "0.8");
    }),
  ]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
  ].join("\n");
}

function serve(xml: string, source: "live" | "stale") {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "X-Sitemap-Source": source,
      "Cache-Control": "public, max-age=60, stale-if-error=86400",
    },
  });
}

// The last successful file survives process and container restarts. Atomic
// replacement avoids exposing truncated XML to simultaneous crawlers.
export async function GET() {
  let xml: string;
  try {
    xml = await generate();
  } catch {
    const saved = await readFile(lastGood, "utf8").catch(() => null);
    if (saved?.endsWith("</urlset>")) return serve(saved, "stale");
    return new Response("Catalog temporarily unavailable", {
      status: 503,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }
  const temp = `${lastGood}.${randomUUID()}.tmp`;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(temp, xml, { flag: "wx" });
    await rename(temp, lastGood);
  } catch {
    await unlink(temp).catch(() => undefined);
    console.warn("Could not persist the storefront sitemap");
  }
  return serve(xml, "live");
}
