import { type NextRequest, NextResponse } from "next/server";
import { isSupportedLocale } from "./i18n/config";
import { unavailableCopy } from "./i18n/unavailable";
import { getStoreApiClient } from "./lib/api";

// A document needs its HTTP status before React starts streaming. The API health
// route is a cheap liveness check that performs no database or catalog query.
export async function proxy(request: NextRequest) {
  const locale = request.nextUrl.pathname.split("/")[1] ?? "";
  if (!isSupportedLocale(locale) || request.headers.has("rsc")) return NextResponse.next();
  try {
    const result = await getStoreApiClient().GET("/v1/health", {
      signal: AbortSignal.timeout(2000),
    });
    if (result.response.status < 500) return NextResponse.next();
  } catch {
    // A connection failure is temporary. Do not advertise a missing product to crawlers.
  }
  const copy = unavailableCopy[locale];
  return new NextResponse(
    `<!doctype html><html lang="${locale}"><head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>${copy.title} · CIGAR WHARF</title>
 <style>body{margin:0;background:#faf8f4;color:#0f2140;font:16px/1.6 system-ui;display:grid;place-items:center;min-height:100svh}main{max-width:28rem;margin:1rem;padding:clamp(1rem,6vw,3rem);background:white;border:1px solid #e5ded1;border-radius:1rem;text-align:center}strong{font:600 1rem Georgia,serif;letter-spacing:.16em;color:#785322}h1{font-size:clamp(1.3rem,5vw,1.8rem)}p{color:#475569}a{display:inline-block;background:#0f2140;color:white;border-radius:.65rem;padding:.7rem 1.4rem;text-decoration:none}</style>
 </head><body><main><strong>CIGAR WHARF</strong><h1>${copy.title}</h1><p>${copy.message}</p><a href="">${copy.retry}</a></main></body></html>`,
    {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Retry-After": "30",
        "Cache-Control": "no-store",
      },
    },
  );
}

export const config = {
  matcher: [
    "/:locale/shop",
    "/:locale/products/:slug",
    "/:locale/wishlist",
    "/:locale(zh|en|ja|ko)",
  ],
};
