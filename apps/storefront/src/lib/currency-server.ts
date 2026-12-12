import { cookies } from "next/headers";
import { currencyCookie, type StoreCurrency, storeCurrency } from "./currency";

/** Use the same request preference for server prices, metadata and the client cart. */
export async function getStoreCurrency(): Promise<StoreCurrency> {
  return storeCurrency((await cookies()).get(currencyCookie)?.value);
}
