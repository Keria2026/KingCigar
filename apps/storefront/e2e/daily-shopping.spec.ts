import { expect } from "@playwright/test";
import { button, choose, dialog, test } from "./journey";

test.use({ actionTimeout: 12000 });

test.describe("catalog before hydration", () => {
  test.use({ javaScriptEnabled: false });
  test("keyword search retains the chosen origin, brand and sort when scripts are unavailable", async ({
    page,
  }) => {
    await page.goto("/zh/shop?origin=CU&brand=COHIBA&sort=price_asc");
    const filters = page.locator("main aside");
    await filters.getByLabel("关键词检索").fill("Siglo");
    const [navigation] = await Promise.all([
      page.waitForEvent("response", (response) => response.request().isNavigationRequest()),
      filters.getByLabel("关键词检索").press("Enter"),
    ]);
    const params = new URL(navigation.url()).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      origin: "CU",
      brand: "COHIBA",
      sort: "price_asc",
      q: "Siglo",
    });
    await expect(filters.getByLabel("关键词检索")).toHaveValue("Siglo");
    await expect(page.locator("main article").first()).toContainText("Siglo");
  });
});

test("catalog links use the first value of each repeated filter", async ({ page }) => {
  const response = await page.goto(
    "/zh/shop?origin=CU&origin=DO&brand=COHIBA&brand=Oliva&q=Siglo&q=other",
  );
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/COHIBA|高希霸/);
  await expect(page.locator("main aside input[type=search]")).toHaveValue("Siglo");
});

test("tracking links submit the first order and email and show the lookup result", async ({
  page,
}) => {
  const lookup = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/v1/orders/lookup",
  );
  await page.goto(
    "/zh/orders/track?order=KC-ONE&order=KC-TWO&email=first%40example.test&email=second%40example.test",
  );
  await expect(page.locator("main input").first()).toHaveValue("KC-ONE");
  await expect(page.locator('main input[type="email"]')).toHaveValue("first@example.test");
  const result = await lookup;
  expect(result.request().postDataJSON()).toMatchObject({
    order_number: "KC-ONE",
    email: "first@example.test",
  });
  expect(result.status()).toBe(404);
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
});

test("account links open the first requested mode", async ({ page }) => {
  await page.goto("/zh/account?mode=register&mode=login");
  await expect(button(page, "创建账户")).toBeVisible();
});

test("compact layouts fit four products and quick preview with a mouse", async ({ page }) => {
  await page.goto("/zh/shop");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    const cards = page.locator("main .sku-grid article");
    await expect(cards).toHaveCount(4);
    await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
    await expect(cards.first().locator(".sku-copy p").first()).toBeHidden();
    await expect(button(cards.last(), "快速预览")).toBeInViewport({ ratio: 0.99 });
  }
});

test("keyboard suggestions, directory shortcuts, all-results search and clearing a failed suggestion", async ({
  page,
}) => {
  await page.goto("/zh");
  const header = page.getByRole("banner");
  const search = header.getByRole("search");
  const field = search.getByRole("searchbox");
  await field.fill("Cohiba");
  const first = search.locator('a[href*="/products/"]').first();
  await expect(first).toBeVisible();
  await field.press("ArrowDown");
  await expect(first).toBeFocused();
  await first.press("ArrowUp");
  await expect(field).toBeFocused();
  await field.press("Escape");
  await expect(first).toBeHidden();
  await field.fill("COHIBA");
  await search.locator('a[href$="brand=COHIBA"]').click();
  await expect(page).toHaveURL(/brand=COHIBA/);
  await field.fill("古巴");
  await search.locator('a[href$="origin=CU"]').click();
  await expect(page).toHaveURL(/origin=CU/);
  await field.fill("AF-DC-SDT-ROB-1");
  await search.getByRole("link", { name: "查看全部搜索结果" }).click();
  await expect(page).toHaveURL(/q=AF-DC-SDT-ROB-1/);
  await expect(page.locator("main article")).toHaveCount(1);
  await page.route("**/v1/store/search?*", (route) => route.abort("failed"), { times: 1 });
  await field.fill("NoResultForSearch");
  await expect(search.getByText("暂时无法加载搜索建议")).toBeVisible();
  await field.fill("Siglo");
  await button(search, "搜索").click();
  await expect(page).toHaveURL(/q=Siglo/);
  await expect(page.locator("main article").first()).toBeVisible();
  await header.locator("a.store-logo").click();
  await expect(page).toHaveURL(/\/zh$/);
  await header.locator('a[href$="/orders/track"]:visible').click();
  await expect(page).toHaveURL(/orders\/track$/);
});

test("catalog sidebar, removable filters, all sort options and mobile drawer dismissal", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto("/zh/shop");
  const filters = page.locator("main aside");
  const search = filters.getByLabel("关键词检索");
  await search.fill("Siglo");
  await button(filters, "搜索").click();
  await expect(page).toHaveURL(/q=Siglo/);
  await button(page, /Siglo/)
    .filter({ has: page.locator("svg") })
    .filter({ hasText: "Siglo" })
    .first()
    .click();
  await expect(page).not.toHaveURL(/q=/);
  await filters.getByText("仅看最近 7 天上架").click();
  await expect(page).toHaveURL(/new=1/);
  await filters.getByText("仅看特惠折扣款").click();
  await expect(page).toHaveURL(/on_sale=1/);
  await button(page, "重置筛选").first().click();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  await button(filters, /COHIBA|高希霸/)
    .first()
    .click();
  await expect(page).toHaveURL(/brand=COHIBA/);
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await crumbs.locator('a[href$="/zh/shop"]').click();
  await button(filters, /^Robusto /)
    .first()
    .click();
  await expect(page).toHaveURL(/vitola=Robusto/);
  await button(filters, /^Robusto /)
    .first()
    .click();
  await expect(page).not.toHaveURL(/vitola=/);
  await button(page.getByRole("region", { name: "按产地选购" }), /古巴/).click();
  await expect(page).toHaveURL(/origin=CU/);
  const sort = page.getByRole("combobox", { name: "排序方式" });
  await sort.click();
  const names = await page
    .getByRole("option")
    .evaluateAll((rows) => rows.map((row) => row.textContent?.replace("✓", "").trim() ?? ""));
  expect(names.length).toBeGreaterThanOrEqual(8);
  await page.keyboard.press("Escape");
  for (const name of [...names.slice(1), ...names.slice(0, 1)]) {
    await choose(page, sort, name);
    await expect(sort).toContainText(name);
    await expect(page.locator("main article").first()).toBeVisible();
    await expect(page.locator(".shop-heading [role=status]")).toContainText("款");
  }
  await crumbs.locator('a[href="/zh"]').click();
  await expect(page).toHaveURL(/\/zh$/);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/zh/shop");
  await button(page, "条件筛选").click();
  await dialog(page).getByLabel("关键词检索").fill("Siglo");
  await button(dialog(page), "关闭筛选").click();
  await expect(dialog(page)).toBeHidden();
  await button(page, "条件筛选").click();
  await expect(dialog(page).getByLabel("关键词检索")).toHaveValue("Siglo");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(button(page, "条件筛选")).toBeFocused();
});

test("gallery, keyboard navigation, product assurances, bag links and empty cart", async ({
  page,
}) => {
  test.setTimeout(90000);
  const bag = button(page.getByRole("banner"), /购物袋/);
  await page.goto("/zh/checkout");
  await page.locator('main a[href="/zh/shop"]').first().click();
  await bag.click();
  await dialog(page).locator('a[href="/zh/shop"]').click();
  await expect(dialog(page)).toBeHidden();
  await page.goto("/zh/shop?q=COH-SIG6-SLB-25");
  await page.locator("main article .sku-open").first().click();
  const main = page.locator("main");
  const zoom = button(main, /^Zoom /).first();
  const thumbs = main.locator("button[aria-pressed]:has(img)");
  await expect(thumbs.first()).toHaveAttribute("aria-pressed", "true");
  await button(main, "Next image").first().click();
  await expect(thumbs.nth(1)).toHaveAttribute("aria-pressed", "true");
  await button(main, "Previous image").first().click();
  await expect(thumbs.first()).toHaveAttribute("aria-pressed", "true");
  await thumbs.nth(1).click();
  await thumbs.nth(1).press("ArrowLeft");
  await expect(thumbs.first()).toHaveAttribute("aria-pressed", "true");
  await zoom.press("ArrowRight");
  await zoom.click();
  await button(dialog(page), "Next image").click();
  await button(dialog(page), "Previous image").click();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await button(dialog(page), "Close lightbox").click();
  await expect(dialog(page)).toBeHidden();
  for (const title of [
    /69% Boveda 恒湿封装/,
    /智能分箱海淘方案/,
    /Intertabak AG 官方总代授权溯源/,
  ]) {
    const toggle = button(main, title);
    if ((await toggle.getAttribute("aria-expanded")) === "true") {
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
    }
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }
  const buy = main.locator(".sku-buy");
  await button(buy, "收藏").click();
  await expect(button(buy, "收藏")).toHaveAttribute("aria-pressed", "true");
  await button(buy, "增加数量").click();
  await button(buy, "减少数量").click();
  await button(buy, /加入购物袋|加入雪茄盒/).click();
  for (const index of [0, 1]) {
    await bag.click();
    const links = dialog(page).locator('a[href*="/products/"]');
    await expect(links).toHaveCount(2);
    await links.nth(index).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(/products\//);
  }
  await main.locator('a[href="/zh/shop"]').first().click();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  await page.locator("main article h3 a").first().click();
  await main.locator('a[href="/zh"]').first().click();
  await expect(page).toHaveURL(/\/zh$/);
});

test("buy directly on a card, clear the chip row, and follow quick view to the same product", async ({
  page,
}) => {
  await page.goto("/zh/shop?q=AF-DC-SDT-ROB-1");
  const main = page.locator("main");
  const card = main.locator("article").first();
  await expect(main.locator("article")).toHaveCount(1);
  const name = (await card.locator("h3").textContent())?.trim() ?? "";
  expect(name).not.toBe("");
  await card.hover();
  await button(card, "加入购物袋").click();
  const bag = button(page.getByRole("banner"), /购物袋/);
  await expect(bag).toHaveAccessibleName(/1/);
  const details = "**/v1/products/*";
  await page.route(details, (route) =>
    route.fulfill({ status: 408, json: { detail: "Preview timeout" } }),
  );
  await button(card, "快速预览").click();
  const modal = dialog(page);
  await expect(button(modal, "重新加载")).toBeVisible();
  await expect(button(modal, "加入购物袋")).toBeDisabled();
  await page.unroute(details);
  await button(modal, "重新加载").click();
  await expect(button(modal, "加入购物袋")).toBeEnabled();
  await expect(modal.getByRole("alert")).toHaveCount(0);
  await dialog(page).getByRole("link", { name: "查看详情" }).click();
  await expect(page).toHaveURL(/products\//);
  await expect(main).toContainText(name);
  await page.goBack();
  await expect(main.locator("article")).toHaveCount(1);
  await button(main, "重置筛选").last().click();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  await bag.click();
  await expect(dialog(page)).toContainText(name);
});
