import { expect, test } from "@playwright/test";
import { createApiClient } from "@repo/api-client";

const shop = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
const api = createApiClient(process.env.E2E_API_URL ?? "http://localhost:18082");

test("a cart above the order limit keeps all lines and recovers after one removal", async ({
  page,
}) => {
  const { data } = await api.GET("/v1/products", { params: { query: { locale: "zh" } } });
  const items = data?.products
    .filter((product) => product.total_available_stock > 0)
    .slice(0, 26)
    .map((product) => ({
      skuId: product.sku_id,
      quantity: 1,
      bundleQty: 1,
      productSlug: product.slug,
      title: product.title,
      packagingLabel: product.packaging_label,
      imageKey: product.primary_image_key,
      sticksCount: product.sticks_count,
      availableStock: product.total_available_stock,
    }));
  if (items?.length !== 26) throw new Error("Requires at least 26 in-stock SKUs");
  await page.goto(`${shop}/zh/shop`);
  await page.evaluate(
    (lines) => localStorage.setItem("king_cigar_cart_v1", JSON.stringify(lines)),
    items,
  );
  const quoteStatuses: number[] = [];
  page.on("response", (r) => {
    if (r.url().endsWith("/v1/cart/quote")) quoteStatuses.push(r.status());
  });
  await page.goto(`${shop}/zh/checkout`);
  const submit = page.getByRole("button", { name: "确认订单并前往支付" });
  await expect(
    page.getByRole("complementary").getByText(/购物袋最多放 25 种规格组合/),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await page
    .getByRole("banner")
    .getByRole("button", { name: /购物袋/ })
    .first()
    .click();
  const bag = page.locator('dialog[open][data-placement="end"]');
  const remove = bag.getByRole("button", { name: "移除", exact: true });
  await expect(remove).toHaveCount(26);
  await remove.first().click();
  await expect(remove).toHaveCount(25);
  await expect(bag.getByRole("link", { name: "前往海淘安全结账" })).toBeVisible();
  await page.getByRole("button", { name: "关闭购物袋" }).click();
  await expect(submit).toBeEnabled();
  expect(quoteStatuses.length).toBeGreaterThan(0);
  expect(quoteStatuses.every((status) => status === 200)).toBe(true);
});

test("an unavailable quotation cannot produce a blind checkout and a reload restores it", async ({
  page,
}) => {
  await page.goto(`${shop}/zh/products/oliva-serie-v-melanio-no-4`);
  await page.getByRole("button", { name: "加入购物袋", exact: true }).first().click();
  await page.route("**/v1/cart/quote", (route) =>
    route.fulfill({ status: 503, json: { detail: "QA outage" } }),
  );
  await page.goto(`${shop}/zh/checkout`);
  const submit = page.getByRole("button", { name: "确认订单并前往支付" });
  await expect(
    page.getByRole("complementary").getByText("暂时无法报价，请检查商品和库存后重试。"),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await page.unroute("**/v1/cart/quote");
  await page.reload();
  await expect(submit).toBeEnabled();
});

test("discount revalidation failure drops stale amounts and allows correction", async ({
  page,
}) => {
  await page.goto(`${shop}/zh/products/oliva-serie-v-melanio-no-4`);
  await page.getByRole("button", { name: "加入购物袋", exact: true }).first().click();
  await page.goto(`${shop}/zh/checkout`);
  const submit = page.getByRole("button", { name: "确认订单并前往支付" });
  const code = page.getByPlaceholder("输入优惠码");
  const apply = page.getByRole("button", { name: "应用", exact: true });
  const applied = page.getByText("优惠码 FREESHIP 已生效");
  await expect(submit).toBeEnabled();
  await code.fill("FREESHIP");
  await expect(submit).toBeDisabled();
  await apply.click();
  await expect(applied).toBeVisible();
  await expect(submit).toBeEnabled();
  await page.route(
    "**/v1/cart/quote",
    (route) => route.fulfill({ status: 503, json: { detail: "QA discount service unavailable" } }),
    { times: 1 },
  );
  await apply.click();
  await expect(page.getByText("QA discount service unavailable")).toBeVisible();
  await expect(applied).toBeHidden();
  await expect(submit).toBeDisabled();
  await apply.click();
  await expect(applied).toBeVisible();
  await code.fill("INVALID_DISCOUNT");
  await apply.click();
  await expect(page.getByText(/优惠码无效/)).toBeVisible();
  await expect(submit).toBeDisabled();
  await code.clear();
  await expect(submit).toBeEnabled();
});

test("locale redirects retain campaign parameters and sitemap indexes each active SKU", async ({
  request,
}) => {
  const response = await request.get(`${shop}/?ref=TEST123&tag=A&tag=B`);
  expect(response.ok()).toBe(true);
  const target = new URL(response.url());
  expect(target.pathname).toBe("/zh");
  expect(target.searchParams.get("ref")).toBe("TEST123");
  expect(target.searchParams.getAll("tag")).toEqual(["A", "B"]);
  const sitemap = await request.get(`${shop}/sitemap.xml`);
  expect(sitemap.ok()).toBe(true);
  const xml = await sitemap.text();
  const { data } = await api.GET("/v1/products", { params: { query: { locale: "zh" } } });
  expect(data?.products.length).toBeGreaterThan(0);
  for (const locale of ["zh", "en", "ja", "ko"]) {
    expect(xml).toContain(`/${locale}/shop</loc>`);
    for (const product of data?.products ?? [])
      expect(xml).toContain(`/${locale}/products/${product.slug}</loc>`);
  }
});

test("an expired customer session returns to login and does not loop on retries", async ({
  page,
}) => {
  await page.goto(`${shop}/zh/shop`);
  await page.evaluate(() => sessionStorage.setItem("kc.customer.session", "expired"));
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/v1/customer/orders" && r.request().method() === "GET",
  );
  await page.goto(`${shop}/zh/account`);
  expect((await response).status()).toBe(401);
  await expect(page.locator("main input[name=password]")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("kc.customer.session"))).toBeNull();
});

test("checkout keeps the cart and unlocks email when a session expires before submission", async ({
  page,
}) => {
  await page.goto(`${shop}/zh/products/oliva-serie-v-melanio-no-4`);
  await page.getByRole("button", { name: "加入购物袋", exact: true }).first().click();
  await page.evaluate(() => sessionStorage.setItem("kc.customer.session", "expired-after-prefill"));
  await page.route("**/v1/customer/me", (route) =>
    route.fulfill({
      json: { email: "prefill@example.test", full_name: "测试收件人" },
    }),
  );
  await page.goto(`${shop}/zh/checkout`);
  const email = page.locator("main input[type=email]");
  await expect(email).toHaveValue("prefill@example.test");
  await expect(email).not.toBeEditable();
  await page.getByPlaceholder("+86 138 0000 0000").fill("+86 13900000000");
  await page.getByPlaceholder(/上海市/).fill("浙江省");
  await page.getByPlaceholder(/静安区/).fill("杭州市");
  await page.getByPlaceholder(/200040/).fill("310000");
  const address = page.getByPlaceholder(/街道/);
  await address.fill("测试路 8 号");
  const submissions: number[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith("/v1/orders") && response.request().method() === "POST")
      submissions.push(response.status());
  });
  const submit = page.getByRole("button", { name: "确认订单并前往支付" });
  await submit.click();
  await expect(page.getByText(/登录已过期/)).toBeVisible();
  await expect(email).toBeEditable();
  await expect(address).toHaveValue("测试路 8 号");
  await expect(submit).toBeEnabled();
  expect(await page.evaluate(() => sessionStorage.getItem("kc.customer.session"))).toBeNull();
  expect(submissions).toEqual([401]);
});
