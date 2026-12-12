import { expect, type Locator, type Page } from "@playwright/test";
import { button, shopOrigin, test } from "./journey";

async function destination(page: Page, link: Locator) {
  const href = await link.getAttribute("href");
  expect(href).toMatch(/^\/zh(\/|$)/);
  const url = new URL(href ?? "", shopOrigin);
  expect(url.origin).toBe(shopOrigin);
  await link.click();
  await expect(page).toHaveURL(url.href);
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^404$/ })).toHaveCount(0);
  if (url.pathname.endsWith("/shop") && url.searchParams.has("brand")) {
    await expect(page.locator("main .sku-grid article").first()).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/zh$/);
}

test.use({ actionTimeout: 15000 });

test("navigate all home banner actions, brand tiles, feature pages, articles and footer destinations", async ({
  page,
}) => {
  test.setTimeout(215000);
  await page.goto("/zh");
  const dots = page.locator(".hero-dots button");
  await expect(dots.first()).toBeVisible();
  const count = await dots.count();
  expect(count).toBeGreaterThanOrEqual(2);
  const controls = page.locator(".hero-links a");
  for (let i = 0; i < count; i++) {
    const dot = dots.nth(i);
    await dot.click();
    await expect(dot).toHaveAttribute("aria-current", "true");
    const size = await controls.count();
    expect(size).toBeGreaterThan(0);
    for (let j = 0; j < size; j++) {
      await dot.click();
      await expect(dot).toHaveAttribute("aria-current", "true");
      await destination(page, controls.nth(j));
    }
  }
  const groups = [
    'main a[href*="/shop?brand="]',
    'main a[href^="/zh/blog"]',
    'main a[href^="/zh/pages/"]',
    'footer a[href^="/zh"]',
  ];
  let checked = 0;
  for (const selector of groups) {
    const links = page.locator(selector);
    const list = await links.evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")));
    for (const path of new Set(list)) {
      if (!path) throw Error("Missing href");
      await test.step(path, async () => {
        await destination(page, page.locator(`${selector}[href="${path}"]`).first());
        checked++;
      });
    }
  }
  expect(checked).toBeGreaterThan(20);
  const mail = page.locator('footer a[href^="mailto:"]').first();
  await expect(mail).toHaveAttribute("href", /^mailto:[^@\s]+@[^@\s]+$/);
  await mail.evaluate((el) =>
    el.addEventListener("click", (event) => event.preventDefault(), { once: true }),
  );
  await mail.click();
  await expect(page).toHaveURL(/\/zh$/);
  await page.goto("/zh/blog");
  await page.locator('main a[href*="/blog/"]').first().click();
  await page.locator('main a[href="/zh/blog"]').first().click();
  await expect(page).toHaveURL(/\/zh\/blog$/);
});

test("hover away from brands, use every primary link and recover from empty results and wishlist", async ({
  page,
}) => {
  await page.goto("/zh");
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  const brands = button(nav, "品牌");
  await brands.hover();
  await expect(brands).toHaveAttribute("aria-expanded", "true");
  const all = nav.getByRole("link", { name: "全部商品", exact: true });
  await all.hover();
  await expect(brands).toHaveAttribute("aria-expanded", "false");
  await all.click();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  for (const [title, key] of [
    ["惊喜促销", "on_sale"],
    ["最新上架", "new"],
  ] as const) {
    await nav.getByRole("link", { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${key}=1`));
    await expect(page.locator("main h1")).toContainText(title);
  }
  await page.getByRole("banner").getByRole("link", { name: "收藏" }).click();
  await page.locator('main a[href="/zh/shop"]').first().click();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  await page.goto("/zh/shop?q=no-match-46513235");
  await expect(page.locator("main article")).toHaveCount(0);
  await button(page.locator("main"), "重置筛选").last().click();
  await expect(page.locator("main .sku-grid article").first()).toBeVisible();
  await expect(page).toHaveURL(/\/zh\/shop$/);
});
