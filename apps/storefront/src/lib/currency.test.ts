import { expect, test } from "bun:test";
import { storeCurrency } from "./currency";

test("new visitors and unrecognized or obsolete currency cookies start in HKD", () => {
  for (const code of [undefined, null, "", "CNY", "CHF", "USD ", "HKD"]) {
    expect(storeCurrency(code)).toBe("HKD");
  }
  expect(storeCurrency("USD")).toBe("USD");
});
