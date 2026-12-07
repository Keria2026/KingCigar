import { type components, createApiClient } from "@repo/api-client";

const DEFAULT_API_BASE = "http://localhost:8082";

/** Resolves Go API base URL across SSR server components and browser components. */
export function getApiBaseUrl(): string {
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
export type CurrencyDTO = components["schemas"]["Currency"];
export type CollectionSummaryDTO = components["schemas"]["CollectionSummary"];
export type ProductCardDTO = components["schemas"]["ProductCard"];
export type FilterFacetsDTO = components["schemas"]["FilterFacets"];
export type ProductDetailDTO = components["schemas"]["ProductDetail"];
export type ProductSKUDTO = components["schemas"]["ProductSKU"];
export type BundleTierDTO = components["schemas"]["BundleTier"];
export type ReviewDTO = components["schemas"]["Review"];
export type CartQuoteDTO = components["schemas"]["CartQuote"];
export type QuotedLineDTO = components["schemas"]["QuotedLine"];
export type OrderDetailDTO = components["schemas"]["Detail"];
export type CreateOrderInputDTO = components["schemas"]["CreateOrderInput"];
export type StoreSearchResultDTO = components["schemas"]["StoreSearchResult"];

/** Fetches global store config (locales, currencies, shipping thresholds, active payment gateway). */
export async function fetchStoreConfig(): Promise<StoreConfigDTO | null> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/store/config");
    return res.data ?? null;
  } catch {
    return null;
  }
}

/** Fetches active catalog collections localized for the active language. */
export async function fetchCollections(locale: string): Promise<CollectionSummaryDTO[]> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/collections", {
      params: { query: { locale } },
    });
    return res.data?.collections ?? [];
  } catch {
    return [];
  }
}

/** Fetches one collection detail and sorted products. */
export async function fetchCollectionDetail(
  slug: string,
  locale: string,
  currency: string,
  sort = "featured",
): Promise<components["schemas"]["CollectionDetail"] | null> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/collections/{slug}", {
      params: {
        path: { slug },
        query: {
          locale,
          currency,
          sort: sort as
            | "featured"
            | "best_selling"
            | "rating_desc"
            | "alpha_asc"
            | "alpha_desc"
            | "price_asc"
            | "price_desc"
            | "date_asc"
            | "date_desc",
        },
      },
    });
    return res.data ?? null;
  } catch {
    return null;
  }
}

export interface ProductQueryParams {
  locale: string;
  currency: string;
  q?: string;
  brand?: string;
  origin?: string;
  vitola?: string;
  strength?: number;
  onSale?: boolean;
  newOnly?: boolean;
  featured?: boolean;
  sort?: string;
}

/** Fetches filterable storefront products plus dynamic facet counts. */
export async function fetchProducts(params: ProductQueryParams): Promise<{
  currency: string;
  products: ProductCardDTO[];
  facets: FilterFacetsDTO;
}> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/products", {
      params: {
        query: {
          locale: params.locale,
          currency: params.currency,
          ...(params.q ? { q: params.q } : {}),
          ...(params.brand ? { brand: params.brand } : {}),
          ...(params.origin ? { origin: params.origin } : {}),
          ...(params.vitola ? { vitola: params.vitola } : {}),
          ...(params.strength !== undefined && params.strength > 0
            ? { strength: params.strength }
            : {}),
          ...(params.onSale ? { on_sale: true } : {}),
          ...(params.newOnly ? { new_only: true } : {}),
          ...(params.featured ? { featured: true } : {}),
          ...(params.sort
            ? {
                sort: params.sort as
                  | "featured"
                  | "best_selling"
                  | "rating_desc"
                  | "alpha_asc"
                  | "alpha_desc"
                  | "price_asc"
                  | "price_desc"
                  | "date_asc"
                  | "date_desc",
              }
            : {}),
        },
      },
    });
    if (res.data) {
      return {
        currency: res.data.currency,
        products: res.data.products,
        facets: res.data.facets,
      };
    }
  } catch {
    // Graceful empty fallback when backend is unreachable during static checks.
  }
  return {
    currency: params.currency,
    products: [],
    facets: {
      brands: [],
      origins: [],
      vitolas: [],
      min_price_minor: 0,
      max_price_minor: 0,
    },
  };
}

/** Fetches complete cigar detail, SKUs, bundle tiers, reviews, and related products. */
export async function fetchProductDetail(
  slug: string,
  locale: string,
  currency: string,
): Promise<ProductDetailDTO | null> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/products/{slug}", {
      params: {
        path: { slug },
        query: { locale, currency },
      },
    });
    return res.data ?? null;
  } catch {
    return null;
  }
}

/** Fetches latest verified customer reviews for social proof sections. */
export async function fetchReviews(locale: string, limit = 6): Promise<ReviewDTO[]> {
  const client = getStoreApiClient();
  try {
    const res = await client.GET("/v1/reviews", {
      params: { query: { locale, limit } },
    });
    return res.data?.reviews ?? [];
  } catch {
    return [];
  }
}
