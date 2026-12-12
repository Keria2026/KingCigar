import { type components, createApiClient, type operations } from "@repo/api-client";

const DEFAULT_API_BASE = "http://localhost:8082";

/** Resolves Go API base URL across SSR server components and browser components. */
function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return (
      process.env.INTERNAL_API_BASE_URL ??
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      DEFAULT_API_BASE
    ).replace(/\/+$/, "");
  }
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? DEFAULT_API_BASE).replace(/\/+$/, "");
}

/** Creates an openapi-fetch typed API client bound to the Go backend. */
export function getStoreApiClient() {
  return createApiClient(getApiBaseUrl(), {
    cache: "no-store",
  });
}

export type StoreConfigDTO = components["schemas"]["Config"];
export type CatalogOrigin = components["schemas"]["StoreSearchOrigin"];
export type CatalogBrand = components["schemas"]["CatalogBrand"];
export type ProductCardDTO = components["schemas"]["ProductCard"];
export type FilterFacetsDTO = components["schemas"]["FilterFacets"];
export type ProductDetailDTO = components["schemas"]["ProductDetail"];
export type ReviewDTO = components["schemas"]["Review"];
export type CartQuoteDTO = components["schemas"]["CartQuote"];
export type OrderDetailDTO = components["schemas"]["Detail"];
export type StoreSearchResultDTO = components["schemas"]["StoreSearchResult"];

/** Fetches global store config (locales, currencies, shipping thresholds, active payment gateway). */
export async function fetchStoreConfig(): Promise<StoreConfigDTO | null> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/store/config", { signal: AbortSignal.timeout(5000) });
    return res.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchDirectory(
  locale: string,
): Promise<components["schemas"]["CatalogBrandListBody"]> {
  try {
    const result = await getStoreApiClient().GET("/v1/brands", {
      params: { query: { locale } },
      signal: AbortSignal.timeout(5000),
    });
    if (result.data) return result.data;
  } catch {
    // Other pages stay usable if the directory is unavailable.
  }
  return { brands: [], origins: [] };
}

export async function fetchBrands(locale: string): Promise<CatalogBrand[]> {
  return (await fetchDirectory(locale)).brands;
}

type ProductQueryParams = NonNullable<operations["list-products"]["parameters"]["query"]>;
export type ProductSort = NonNullable<ProductQueryParams["sort"]>;

/** Fetches filterable storefront products plus dynamic facet counts. */
export async function fetchProducts(
  params: ProductQueryParams,
): Promise<components["schemas"]["ListProductsResponseBody"]> {
  const res = await getStoreApiClient().GET("/v1/products", {
    params: { query: params },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.data || !Array.isArray(res.data.products) || !res.data.facets)
    throw new Error("Catalog could not be loaded");
  return res.data;
}

/** Fetches complete cigar detail, SKUs, bundle tiers, reviews, and related products. */
export async function fetchProductDetail(
  slug: string,
  locale: string,
  currency: string,
): Promise<ProductDetailDTO | null> {
  const res = await getStoreApiClient().GET("/v1/products/{slug}", {
    params: { path: { slug }, query: { locale, currency } },
    signal: AbortSignal.timeout(5000),
  });
  if (res.response.status === 404 && res.error?.status === 404) return null;
  if (!res.data?.sku) throw new Error("Product could not be loaded");
  return res.data;
}

/** Fetches latest verified customer reviews for social proof sections. */
export async function fetchReviews(locale: string, limit = 6): Promise<ReviewDTO[]> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/reviews", {
      params: { query: { locale, limit } },
      signal: AbortSignal.timeout(5000),
    });
    return res.data?.reviews ?? [];
  } catch {
    return [];
  }
}
