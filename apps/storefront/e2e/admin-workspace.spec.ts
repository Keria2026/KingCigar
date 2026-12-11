import { expect, test } from "@playwright/test";

const adminUrl = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";

test("brand links, search and stock share the SKU toolbar across desktop and mobile", async ({
  page,
}) => {
  const password = process.env.PRIMARY_ADMIN_PASSWORD ?? "";
  test.skip(!password, "Requires the local test administrator");
  await page.goto(`${adminUrl}/brands`);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  const brandLink = page.getByRole("link", { name: "查看 SKU" }).first();
  await expect(brandLink).toBeVisible();
  const shell = await page.getByRole("main").elementHandle();
  await brandLink.click();

  const filters = page.getByRole("search", { name: "SKU 筛选" });
  const brand = filters.getByRole("combobox", { name: "品牌", exact: true });
  const search = filters.getByRole("searchbox", { name: "搜索 SKU" });
  await expect(page).toHaveURL((url) => Boolean(url.searchParams.get("brand")));
  await expect(brand).toBeEnabled();
  await expect(brand).not.toHaveText("全部品牌");
  await expect(filters.getByRole("combobox")).toHaveCount(3);
  await expect(search).toBeVisible();
  const fields = filters.locator(":scope > *");
  const controls = filters.locator(".admin-glass-input, [role=combobox]");
  const heights = await controls.evaluateAll((items) =>
    items.map((item) => getComputedStyle(item).height),
  );
  expect(heights).toEqual(["40px", "40px", "40px", "40px"]);
  const row = await fields.evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().top)),
  );
  expect(new Set(row).size).toBe(1);

  const field = await search.elementHandle();
  await brand.click();
  await page.getByRole("option", { name: "全部品牌", exact: true }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("brand"));
  expect(await search.evaluate((node, before) => node === before, field)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(filters).toBeInViewport({ ratio: 1 });
  const edges = await fields.evaluateAll((items) =>
    items.map((item) => Math.round(item.getBoundingClientRect().left)),
  );
  expect(new Set(edges).size).toBe(1);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#admin-nav a[href="/audit"]').click();
  const audit = page.getByRole("search", { name: "操作记录筛选" });
  await audit.getByRole("searchbox", { name: "搜索记录" }).fill("no-such-audit-record");
  await expect(page.getByText("没有匹配的操作记录")).toBeVisible();
  await expect(audit.getByRole("combobox", { name: "操作对象" })).toBeVisible();
  const main = page.getByRole("main");
  expect(await main.evaluate((node, before) => node === before, shell)).toBe(true);
  await expect(main).toHaveCSS("opacity", "1");
  const content = main.locator(":scope > :first-child");
  await expect(content).toHaveCSS("animation-name", "kc-view-in");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goBack();
  await expect(filters).toBeVisible();
  await expect(content).toHaveCSS("animation-name", "none");
});
