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
  // A second outage must still leave the buyer a working tracking path.
  await page.route("**/v1/orders/lookup", (route) => route.abort("failed"), { times: 1 });
  await page.reload();
  await page.getByRole("link", { name: /未能找回回执/ }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/zh/orders/track");
  await page.goto("/zh/checkout");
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

async function operator(staff: Page) {
  const token = await staff.evaluate(() => sessionStorage.getItem("kc.admin.session"));
  return createApiClient(apiURL, { headers: { Authorization: `Bearer ${token}` } });
}

async function priceFixture(staff: Page) {
  const client = await operator(staff);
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
  return { client, before, original, reprice };
}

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
    const { before, original, reprice } = await priceFixture(staff);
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

test("use the configured cashier from both a guest receipt and tracking without leaking a referrer", async ({
  page,
  browser,
}) => {
  test.skip(!adminPassword, "Requires an isolated administrator");
  test.setTimeout(90000);
  const staff = await browser.newPage();
  try {
    await login(staff, "/payments");
    const client = await operator(staff);
    const prior = (await client.GET("/v1/admin/payment-providers")).data?.channels.find(
      (channel) => channel.is_active,
    );
    if (!prior) throw Error("No active checkout gateway");
    const activate = async (code: string) => {
      const res = await client.POST("/v1/admin/payment-providers/{code}/activate", {
        params: { path: { code } },
      });
      expect(res.data?.is_active).toBe(true);
    };
    const code = `cashier_${randomUUID().slice(0, 8)}`;
    const cashier = "https://checkout.example.test/pay";
    const create = await client.POST("/v1/admin/payment-providers", {
      body: {
        api_base_url: "",
        checkout_base_url: `${cashier}?store=wharf`,
        code,
        config: { redirect_external: "true" },
        display_name: "模拟收银台",
        is_enabled: true,
        mode: "sandbox",
        provider_type: "custom_hosted",
        public_key: "test-merchant",
        secret_key: randomUUID(),
        sort_order: 40,
        supported_currencies: ["HKD", "USD"],
        webhook_secret: randomUUID(),
      },
    });
    expect(create.data?.code).toBe(code);
    try {
      await activate(code);
      await page.route("https://checkout.example.test/**", (route) =>
        route.fulfill({ contentType: "text/html", body: "<main>Test cashier</main>" }),
      );
      await add(page);
      await checkout(page, `hosted-${randomUUID()}@example.test`);
      await submit(page).click();
      await expect(receipt(page)).toHaveText(/^KC-/);
      const number = (await receipt(page).textContent())?.trim() ?? "";
      const params = { path: { order_number: number } };
      const { data: order } = await client.GET("/v1/admin/orders/{order_number}", { params });
      if (!order) throw Error("Missing cashier order");
      const link = page.locator("main").getByRole("link", { name: "前往支付", exact: true });
      const check = async () => {
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
        await expect(page.locator("main").getByRole("slider")).toHaveCount(0);
        const url = new URL((await link.getAttribute("href")) ?? "");
        expect(url.origin + url.pathname).toBe(cashier);
        expect(Object.fromEntries(url.searchParams)).toEqual({
          store: "wharf",
          provider: code,
          order: number,
          amount_minor: String(order.total_minor),
          currency: "HKD",
          locale: "zh",
        });
      };
      await check();
      await page.getByRole("link", { name: /前往订单追踪页/ }).click();
      await expect(page).toHaveURL((url) => url.pathname === "/zh/orders/track");
      await check();
      const navigation = page.waitForRequest("https://checkout.example.test/**");
      await link.click();
      expect((await navigation).headers().referer).toBeUndefined();
      await expect(page.locator("main")).toHaveText("Test cashier");
      const cancel = await client.PATCH("/v1/admin/orders/{order_number}", {
        params,
        body: { status: "cancelled", note: "模拟收银台验收完成" },
      });
      expect(cancel.response.ok).toBe(true);
    } finally {
      await activate(prior.code);
      const remove = await client.DELETE("/v1/admin/payment-providers/{code}", {
        params: { path: { code } },
      });
      expect(remove.response.ok).toBe(true);
    }
  } finally {
    await staff.close();
  }
});

test("keep free shipping and the unused coupon when a HK$10 reduction would raise the final total", async ({
  page,
  browser,
}) => {
  test.skip(!adminPassword, "Requires an isolated administrator");
  test.setTimeout(90000);
  const staff = await browser.newPage();
  try {
    await login(staff, "/orders");
    const { client, original, reprice } = await priceFixture(staff);
    const code = `NOLOSS${randomUUID().slice(0, 8).toUpperCase()}`;
    const voucher = await client.POST("/v1/admin/discounts", {
      body: {
        title: "免邮临界金额",
        code,
        discount_type: "fixed_hkd_minor",
        is_automatic: false,
        min_order_hkd_minor: 0,
        value_int: 1000,
        max_uses: 1,
        status: "active",
      },
    });
    if (!voucher.data) throw Error("Missing test voucher");
    const id = voucher.data.id;
    try {
      await reprice(161963);
      await add(page);
      await checkout(page, `free-${randomUUID()}@example.test`);
      await expect(total(page)).toContainText("HK$1,619.63");
      const quote = page.locator("main aside");
      const apply = async () => {
        await quote.getByPlaceholder(/优惠码/).fill(code);
        await button(quote, "应用").click();
        await expect(quote.getByRole("status")).toContainText("已保留更低的无券价格");
        await expect(quote).toContainText("+HK$236.18");
        await expect(quote).toContainText("HK$1,855.81");
        await expect(total(page)).toContainText("HK$1,619.63");
      };
      await apply();
      await button(quote, "移除优惠码").click();
      await expect(quote).not.toContainText("+HK$236.18");
      await apply();
      await submit(page).click();
      await expect(receipt(page)).toHaveText(/^KC-/);
      await expect(page.locator("main dl")).toContainText("HK$1,619.63");
      const saved = await client.GET("/v1/admin/discounts");
      expect(saved.data?.discounts.find((v) => v.id === id)?.used_count).toBe(0);
    } finally {
      await reprice(original.base_price_hkd_minor);
      const deleted = await client.DELETE("/v1/admin/discounts/{id}", { params: { path: { id } } });
      expect(deleted.response.ok).toBe(true);
    }
  } finally {
    await staff.close();
  }
});
