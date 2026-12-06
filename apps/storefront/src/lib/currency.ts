export const SUPPORTED_CURRENCIES = ["CNY", "CHF", "USD", "EUR", "HKD"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_COOKIE_NAME = "kc_currency";

/** Resolves a valid display currency defaulting to CNY for Simplified Chinese Haitao users. */
export function resolvePreferredCurrency(
  raw: string | undefined,
  locale: string,
  allowedCodes?: readonly string[],
): SupportedCurrency {
  const defaultCode: SupportedCurrency = locale === "zh" ? "CNY" : "CHF";
  if (!raw) {
    return defaultCode;
  }
  const upper = raw.trim().toUpperCase();
  const isKnown = (SUPPORTED_CURRENCIES as readonly string[]).includes(upper);
  if (!isKnown) {
    return defaultCode;
  }
  if (allowedCodes && allowedCodes.length > 0 && !allowedCodes.includes(upper)) {
    return defaultCode;
  }
  return upper as SupportedCurrency;
}

/** Returns concise currency pill labels including symbols for switcher controls. */
export function getCurrencyLabel(code: string): string {
  switch (code.toUpperCase()) {
    case "CNY":
      return "CNY ¥";
    case "CHF":
      return "CHF Fr.";
    case "USD":
      return "USD $";
    case "EUR":
      return "EUR €";
    case "HKD":
      return "HKD HK$";
    default:
      return code.toUpperCase();
  }
}
