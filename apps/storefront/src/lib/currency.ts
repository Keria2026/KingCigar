export const currencyOptions = [
  { value: "HKD", label: "HK$ HKD" },
  { value: "USD", label: "US$ USD" },
] as const;

export type StoreCurrency = (typeof currencyOptions)[number]["value"];
export const currencyCookie = "cw_currency";

export function storeCurrency(code: unknown): StoreCurrency {
  return code === "USD" ? "USD" : "HKD";
}
