"use client";

import { getStoreApiClient, type StoreSearchResultDTO } from "../../lib/api";

const inFlightRequests = new Map<string, Promise<StoreSearchResultDTO | null>>();

/** Coalesces concurrent layer requests for the same storefront search query into one HTTP call. */
export function fetchStoreSearch(
  query: string,
  locale: string,
  currency: string,
  signal?: AbortSignal,
): Promise<StoreSearchResultDTO | null> {
  const cleaned = query.trim();
  const key = `${locale}::${currency}::${cleaned}`;
  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing;
  }

  const request = getStoreApiClient()
    .GET("/v1/store/search", {
      params: {
        query: {
          q: cleaned,
          locale,
          currency,
          limit: 6,
        },
      },
      ...(signal ? { signal } : {}),
    })
    .then((res) => res.data ?? null)
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, request);
  return request;
}
