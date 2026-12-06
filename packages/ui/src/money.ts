/**
 * Formats an exact integer minor-unit monetary value using Intl.NumberFormat.
 * Never performs currency conversion on the client.
 */
export function formatMinorAmount(
  amountMinor: number,
  currency: string,
  locale: string,
  minorUnit = 2,
): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError("amountMinor must be a safe integer in smallest currency units");
  }
  const divisor = 10 ** minorUnit;
  const code = currency.toUpperCase();
  const formatted = new Intl.NumberFormat(locale === "zh" ? "zh-CN" : locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: minorUnit,
    maximumFractionDigits: minorUnit,
  }).format(amountMinor / divisor);

  if (locale.startsWith("zh") && code === "CHF") {
    return formatted.replace("CHF", "瑞士法郎 ");
  }
  return formatted;
}
