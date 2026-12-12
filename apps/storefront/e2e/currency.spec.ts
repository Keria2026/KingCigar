import { expect, test } from "@playwright/test";

test("currency follows the shopper across filters, language, search, detail and mobile reload", async ({
  page,
}) => {
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/zh/shop?q=Cohiba");
  const header = page.getByRole("banner");
  const selection = header.getByRole("combobox", { name: "计价币种" });
  const item = page.locator("article").first();
  await expect(item).toContainText("HK$");
  await expect(selection).toContainText("HKD");
  await selection.click();
  await page.getByRole("option", { name: /USD/ }).click();
  await expect(selection).toContainText("USD");
  await expect(item).toContainText("US$");
  expect(new URL(page.url()).searchParams.get("q")).toBe("Cohiba");
  await header.locator('button[aria-label^="Language:"]').click();
  await header.locator('a[hrefLang="en"]').click();
  await expect(header.getByRole("combobox", { name: "Currency" })).toContainText("USD");
  await expect(item).toContainText("US$");
  const search = header.getByRole("searchbox");
  await search.fill("Cohiba");
  const result = header.getByRole("search").locator('a[href*="/products/"]').first();
  await expect(result).toContainText("US$");
  await result.click();
  await expect(page).toHaveURL(/\/en\/products\//);
  await expect(page.locator("main")).toContainText("US$");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const mobile = header.getByRole("combobox", { name: "Currency" });
  await expect(mobile).toContainText("USD");
  await mobile.click();
  await page.getByRole("option", { name: /HKD/ }).click();
  await expect(page.locator("main")).toContainText("HK$");
  await expect(page.locator("main")).not.toContainText("US$");
  await expect(mobile).toContainText("HKD");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(errors).toEqual([]);
});
