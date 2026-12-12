import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { fetchVerificationCodeFromMailpit } from "./checkout-helpers";

const shop = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
const admin = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
test.use({ actionTimeout: 15_000 });

async function openFirstProduct(page: Page) {
  await page.goto(`${shop}/zh/shop`);
  await page.locator("article h3 a").first().click();
  await expect(page.getByRole("button", { name: "增加数量" })).toBeVisible();
}

test("mobile empty states, persistent wishlist and removing its last item", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${shop}/zh/shop?q=${encodeURIComponent(`无此规格 & ${randomUUID()}`)}`);
  await expect(page.getByText("未找到符合当前筛选条件的雪茄")).toBeVisible();
  await page.goto(`${shop}/zh/checkout`);
  await expect(page.getByText("您的购物袋暂无商品，请先挑选心仪雪茄。")).toBeVisible();
  await expect(page.locator("main button[type=submit]")).toHaveCount(0);
  await openFirstProduct(page);
  await expect(page.getByRole("button", { name: "减少数量" })).toBeDisabled();
  const favorite = page.locator("main").getByRole("button", { name: "收藏", exact: true });
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await page.goto(`${shop}/zh/wishlist`);
  await page.reload();
  const saved = page.locator("main article");
  await expect(saved).toHaveCount(1);
  await saved.getByRole("button", { name: /^收藏/ }).click();
  await expect(page.getByText("您的心愿单暂无藏品")).toBeVisible();
});

test("customer registration rejects an incorrect code, enforces cooldown and logs out", async ({
  page,
}) => {
  const email = `bounds-${randomUUID()}@example.test`;
  await page.goto(`${shop}/zh/account?mode=register`);
  await page.locator('input[name="name"]').fill("边界测试买家");
  await page.locator('input[name="email"]').fill(email);
  await page.getByRole("button", { name: "发送验证码" }).click();
  await expect(page.locator("#account-verification-help")).toContainText("验证码已发送");
  const codeField = page.locator('input[name="verification_code"]');
  const code = await fetchVerificationCodeFromMailpit(email);
  await expect(page.getByRole("button", { name: /\d+\s*秒/ })).toBeDisabled();
  await codeField.fill(code === "000000" ? "000001" : "000000");
  await page.locator("#account-password").fill(randomUUID());
  const submit = page.getByRole("button", { name: "创建账户" });
  const rejected = page.waitForResponse(
    (r) => r.url().endsWith("/v1/auth/customer/register") && r.request().method() === "POST",
  );
  await submit.click();
  expect((await rejected).status()).toBeGreaterThanOrEqual(400);
  await expect(submit).toBeVisible();
  await codeField.fill(code);
  await submit.click();
  await expect(page.getByRole("heading", { name: "我的账户" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /退出/ }).click();
  await page.reload();
  await expect(page.locator("#account-password")).toBeVisible();
});

test("SKU minimum price, duplicate code, zero alert threshold and last sellable unit", async ({
  page,
  browser,
}) => {
  test.setTimeout(105_000);
  const password = process.env.PRIMARY_ADMIN_PASSWORD;
  test.skip(!password, "Requires the test administrator");
  const sku = `BOUNDS-${randomUUID().slice(0, 8).toUpperCase()}`;
  await page.goto(`${admin}/brands`);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator('input[name="password"]').fill(password ?? "");
  await page.getByRole("button", { name: "安全登录" }).click();
  await page
    .getByRole("row")
    .filter({ has: page.getByText("Davidoff", { exact: true }) })
    .getByRole("link", { name: "查看 SKU" })
    .click();
  const editor = page.getByRole("dialog");
  const save = editor.getByRole("button", { name: "保存 SKU 规格" });
  const row = page.getByRole("row").filter({ has: page.getByText(sku, { exact: true }) });
  const openNew = page.getByRole("button", { name: "新增 SKU" });
  async function fillNew() {
    await openNew.click();
    await editor.getByLabel("SKU 展示名称").fill(sku);
    await editor.getByLabel(/SKU 编码/).fill(sku);
    await editor.getByLabel(/销售价/).fill("0.01");
    await editor.getByLabel(/采购成本/).fill("0");
    await editor.getByLabel("可售库存").fill("0");
    await editor.getByLabel("预警阈值").fill("0");
  }
  await fillNew();
  const sale = editor.getByLabel(/销售价/);
  const cost = editor.getByLabel(/采购成本/);
  const usd = editor.getByText("美元 USD", { exact: true });
  const hkd = editor.getByText("港币 HKD", { exact: true });
  await expect(editor).toContainText("US$0.01");
  await usd.click();
  await expect(sale).toHaveValue("0.01");
  await cost.fill("1.13");
  await expect(editor).toContainText("HK$8.80");
  await hkd.click();
  await expect(sale).toHaveValue("0.01");
  await expect(cost).toHaveValue("8.80");
  await cost.fill("0");
  await sale.fill("0.001");
  await save.click();
  await expect(editor).toContainText("港币金额格式无效");
  await editor.getByLabel(/销售价/).fill("0.01");
  await save.click();
  await expect(editor).toBeHidden();
  await expect(row).toContainText("HK$0.01");
  await fillNew();
  const duplicate = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/v1/admin/skus",
  );
  await save.click();
  expect((await duplicate).status()).toBe(409);
  await editor
    .getByRole("button", { name: /取消|关闭弹窗/ })
    .first()
    .click();
  await expect(row).toHaveCount(1);
  const buyer = await browser.newPage();
  try {
    await buyer.goto(`${shop}/zh/shop?q=${sku}`);
    await buyer.locator("article h3 a", { hasText: sku }).click();
    await expect(buyer.getByRole("button", { name: "当前规格暂时售罄" })).toBeDisabled();
    await row.getByRole("button", { name: "编辑规格" }).click();
    await expect(editor.getByLabel("预警阈值")).toHaveValue("0");
    await editor.getByLabel("可售库存").fill("1");
    await save.click();
    await expect(editor).toBeHidden();
    await buyer.reload();
    await expect(buyer.getByRole("button", { name: "增加数量" })).toBeDisabled();
    await buyer.getByRole("button", { name: "加入购物袋", exact: true }).first().click();
    await buyer
      .getByRole("banner")
      .getByRole("button", { name: /购物袋/ })
      .first()
      .click();
    const bag = buyer.locator("dialog[open]");
    await expect(bag.getByRole("button", { name: "增加数量" })).toBeDisabled();
    await bag.getByRole("button", { name: "减少数量" }).click();
    await expect(bag).toContainText("购物袋还是空的");
  } finally {
    await buyer.close();
  }
});

test("a shopper can recover from stale browser storage and start a new cart", async ({ page }) => {
  await page.goto(`${shop}/zh/shop`);
  await page.evaluate(() => {
    localStorage.setItem("king_cigar_cart_v1", JSON.stringify([null, { skuId: 1, quantity: -1 }]));
    localStorage.setItem("king_cigar_wishlist_v1", JSON.stringify({ legacy: true }));
  });
  await page.reload();
  await page
    .getByRole("banner")
    .getByRole("button", { name: /购物袋/ })
    .first()
    .click();
  await expect(page.locator("dialog[open]")).toContainText("购物袋还是空的");
  await page.getByRole("button", { name: "关闭购物袋" }).click();
  await page.goto(`${shop}/zh/wishlist`);
  await expect(page.getByText("您的心愿单暂无藏品")).toBeVisible();
});

test("lost checkout response can be retried without placing a second order", async ({ page }) => {
  test.setTimeout(90_000);
  const email = `retry-${randomUUID()}@example.test`;
  await openFirstProduct(page);
  await page.getByRole("button", { name: "加入购物袋", exact: true }).first().click();
  await page
    .getByRole("banner")
    .getByRole("button", { name: /购物袋/ })
    .first()
    .click();
  await page.locator('dialog[open] a[href$="/checkout"]').click();
  const submit = page.locator('main button[type="submit"]');
  await submit.click();
  await expect(page.locator("main input:invalid").first()).toBeVisible();
  await page.getByPlaceholder("收件人真实姓名").fill("重试买家");
  await page.getByPlaceholder("+86 138 0000 0000").fill("+86 13900000000");
  await page.locator("main input[type=email]").fill(email);
  await page.getByPlaceholder(/上海市/).fill("浙江省");
  await page.getByPlaceholder(/静安区/).fill("杭州市");
  await page.getByPlaceholder(/200040/).fill("310000");
  await page.getByPlaceholder(/街道/).fill("测试路 8 号");
  let committedOrder = "";
  let initialKey: string | undefined;
  await page.route(
    "**/v1/orders",
    async (route) => {
      initialKey = route.request().headers()["idempotency-key"];
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      const body = (await response.json()) as { order_number: string };
      committedOrder = body.order_number;
      await route.abort("failed");
    },
    { times: 1 },
  );
  await submit.click();
  await expect(submit).toBeEnabled();
  await expect.poll(() => committedOrder).toMatch(/^KC-/);
  expect(initialKey).toBeTruthy();
  const retry = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/v1/orders" && r.request().method() === "POST",
  );
  await submit.click();
  const response = await retry;
  expect(response.status()).toBe(201);
  expect(response.request().headers()["idempotency-key"]).toBe(initialKey);
  await expect(page.locator("main dl")).toContainText(committedOrder);
  await page.reload();
  await expect(page.locator("main dl")).toContainText(committedOrder);
  const tracker = page.locator('main a[href*="/orders/track"]');
  await expect(tracker).not.toHaveAttribute("href", /email|%40/);
  await tracker.click();
  await expect(page.locator("main")).toContainText(committedOrder);
  expect(page.url()).not.toContain("email=");
});
