import createClient, { type Client, type ClientOptions } from "openapi-fetch";
import type { components, operations, paths } from "./schema";

export type ApiClient = Client<paths>;
export type { components, operations, paths };

/** Creates a strongly typed openapi-fetch client bound to the Go API base URL. */
export function createApiClient(
  baseUrl: string,
  options?: Omit<ClientOptions, "baseUrl">,
): ApiClient {
  return createClient<paths>({
    ...options,
    baseUrl,
  });
}
