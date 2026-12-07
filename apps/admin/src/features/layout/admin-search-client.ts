import { type AdminSearchResult, adminApiClient } from "../../lib/api";

const inFlightRequests = new Map<string, Promise<AdminSearchResult | null>>();

/** Coalesces concurrent layer searches for the same admin query into one RBAC-filtered HTTP call. */
export function fetchAdminSearch(
  query: string,
  locale: string,
  signal?: AbortSignal,
): Promise<AdminSearchResult | null> {
  const cleaned = query.trim();
  const key = `${locale}::${cleaned}`;
  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing;
  }

  const request = adminApiClient
    .GET("/v1/admin/search", {
      params: {
        query: {
          q: cleaned,
          locale,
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
