export const SUPPORTED_CURRENCIES = ["CNY"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_COOKIE_NAME = "kc_currency";

/** Resolves display currency locked to CNY (人民币) across all storefront locales. */
export function resolvePreferredCurrency(
  _raw?: string,
  _locale?: string,
  _allowedCodes?: readonly string[],
): SupportedCurrency {
  return "CNY";
}

/** Returns concise currency pill labels including symbols for display controls. */
export function getCurrencyLabel(code: string): string {
  return code.toUpperCase() === "CNY" ? "CNY ¥" : "CNY ¥";
}
