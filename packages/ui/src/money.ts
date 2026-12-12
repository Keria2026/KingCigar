/** Format integer minor units without converting currencies or losing cents to binary division. */
export function formatMinorAmount(
  amountMinor: number,
  currency: string,
  locale: string,
  minorUnit = 2,
): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError("amountMinor must be a safe integer in smallest currency units");
  }
  if (!Number.isInteger(minorUnit) || minorUnit < 0 || minorUnit > 4) {
    throw new RangeError("Invalid minor unit");
  }
  const code = currency.toUpperCase();
  const formatter = new Intl.NumberFormat(locale === "zh" ? "zh-CN" : locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: minorUnit,
    maximumFractionDigits: minorUnit,
  });
  const scale = 10n ** BigInt(minorUnit);
  const major = BigInt(amountMinor) / scale;
  const fraction = (BigInt(Math.abs(amountMinor)) % scale).toString().padStart(minorUnit, "0");
  return formatter
    .formatToParts(major === 0n && amountMinor < 0 ? -0 : major)
    .map(({ type, value }) => {
      if (type === "fraction") return fraction;
      if (type !== "currency") return value;
      if (code === "USD") return "US$";
      if (code === "HKD") return "HK$";
      if (locale.startsWith("zh") && code === "CHF") return "瑞士法郎";
      return value;
    })
    .join("");
}
