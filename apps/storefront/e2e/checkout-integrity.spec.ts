import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { createApiClient } from "@repo/api-client";
import { adminPassword, button, login, shippingAddress } from "./journey";
import { requireLocalStack } from "./manual-gateway";
import { api, apiURL } from "./order-fixture";

const slug = "hoyo-de-monterrey-epicure-no-2";
const submit = (page: Page) => button(page, "确认订单并前往支付");
const receipt = (page: Page) => page.locator("main dl dd.font-mono");
const total = (page: Page) =>
  page.locator("main").getByText("应付合计", { exact: true }).locator("..").locator("dd");

async function sku() {
  const result = await api.GET("/v1/products/{slug}", { params: { path: { slug } } });
  if (!result.data) throw Error("No test stock");
  return result.data.sku;
}

async function add(page: Page) {
  await page.goto(`/zh/products/${slug}`);
  await button(page, "加入购物袋").first().click();
  await expect(button(page, "购物袋 (1)")).toBeVisible();
}

async function checkout(page: Page, email: string) {
  await page.goto("/zh/checkout");
  await page.locator("main input[type=email]").fill(email);
  await shippingAddress(page);
  await expect(submit(page)).toBeEnabled();
  await expect(total(page)).toContainText("HK$");
}

test.beforeEach(() => requireLocalStack());
test.use({ actionTimeout: 15000 });

test("a lost response can be recovered by refreshing the guest checkout before starting a new purchase", async ({
  page,
}) => {
  const before = await sku();
  const email = `guest-${randomUUID()}@example.test`;
  await add(page);
  await checkout(page, email);
  await page.route(
    "**/v1/orders",
    async (route) => {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  const lost = page.waitForEvent("requestfailed", {
    predicate: (r) => r.url().endsWith("/v1/orders"),
  });
  await submit(page).click();
  await lost;
  await expect(submit(page)).toBeEnabled();
  expect((await sku()).available_stock).toBe(before.available_stock - 1);
  await page.reload();
  await expect(receipt(page)).toHaveText(/^KC-/);
  const first = (await receipt(page).textContent())?.trim() ?? "";
  await page.reload();
  await expect(receipt(page)).toHaveText(first);
  await page.getByRole("link", { name: /前往订单追踪页/ }).click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/zh/orders/track" && url.searchParams.get("order") === first,
  );
  await expect(page.locator("main").getByRole("slider")).toBeVisible();
  expect((await sku()).available_stock).toBe(before.available_stock - 1);
  await add(page);
  await checkout(page, email);
  await submit(page).click();
  await expect(receipt(page)).toHaveText(/^KC-/);
  await expect(receipt(page)).not.toHaveText(first);
  expect((await sku()).available_stock).toBe(before.available_stock - 2);
});

test("concurrent guest tabs receive the same order, reserve once, and reload independent receipts", async ({
  page,
  context,
}) => {
  const before = await sku();
  const email = `guest-${randomUUID()}@example.test`;
  await add(page);
  const other = await context.newPage();
  await Promise.all([checkout(page, email), checkout(other, email)]);
  // Hold the first browser response until both POSTs have reached the API.
  // Otherwise its storage event may prevent the other tab from submitting.
  let ready = 0;
  const gate = Promise.withResolvers<void>();
  await context.route("**/v1/orders", async (route) => {
    const response = await route.fetch();
    if (++ready === 2) gate.resolve();
    await gate.promise;
    await route.fulfill({ response });
  });
  await Promise.all([submit(page).click(), submit(other).click()]);
  try {
    await expect.poll(() => ready, { timeout: 15000 }).toBe(2);
  } finally {
    gate.resolve();
  }
  await expect(receipt(page)).toHaveText(/^KC-/);
  const number = (await receipt(page).textContent())?.trim() ?? "";
  await expect(receipt(other)).toHaveText(number);
  for (const tab of [page, other]) {
    await tab.reload();
    await expect(receipt(tab)).toHaveText(number);
  }
  expect((await sku()).available_stock).toBe(before.available_stock - 1);
});

test("a price change requires a second explicit checkout and reaches the open orders inbox", async ({
  page,
  browser,
}) => {
  test.skip(!adminPassword, "Requires an isolated administrator");
  test.setTimeout(90000);
  const staff = await browser.newPage();
  try {
    await login(staff, "/orders");
    await expect(staff.getByLabel("搜索订单", { exact: true })).toBeVisible();
    const token = await staff.evaluate(() => sessionStorage.getItem("kc.admin.session"));
    const client = createApiClient(apiURL, { headers: { Authorization: `Bearer ${token}` } });
    const before = await sku();
    const params = { path: { id: before.id } };
    const load = async () => {
      const res = await client.GET("/v1/admin/skus/{id}", { params });
      if (!res.data) throw Error("SKU missing");
      return res.data;
    };
    const original = await load();
    async function reprice(amount: number) {
      const prev = await load();
      const res = await client.PATCH("/v1/admin/skus/{id}", {
        params,
        body: {
          base_price_hkd_minor: amount,
          expected_updated_at: prev.updated_at,
        },
      });
      expect(res.data?.base_price_hkd_minor).toBe(amount);
    }
    await add(page);
    await checkout(page, `guest-${randomUUID()}@example.test`);
    const old = (await total(page).textContent())?.trim() ?? "";
    await reprice(original.base_price_hkd_minor - 100);
    try {
      const rejected = page.waitForResponse(
        (r) => r.url().endsWith("/v1/orders") && r.request().method() === "POST",
      );
      await submit(page).click();
      expect((await rejected).status()).toBe(412);
      await expect(page.getByText(/报价已变化/)).toContainText(old);
      await expect(total(page)).not.toHaveText(old);
      await expect(submit(page)).toBeEnabled();
      const updated = (await total(page).textContent())?.trim() ?? "";
      expect((await sku()).available_stock).toBe(before.available_stock);
      await submit(page).click();
      await expect(receipt(page)).toHaveText(/^KC-/);
      await expect(page.locator("main dl")).toContainText(updated);
      const number = (await receipt(page).textContent())?.trim() ?? "";
      await expect(staff.getByRole("row").filter({ hasText: number }).first()).toContainText(
        "待付款",
        { timeout: 15000 },
      );
      expect((await sku()).available_stock).toBe(before.available_stock - 1);
    } finally {
      await reprice(original.base_price_hkd_minor);
    }
  } finally {
    await staff.close();
  }
});
