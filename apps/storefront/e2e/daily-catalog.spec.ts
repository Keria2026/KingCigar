import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import {
  adminPassword,
  button,
  choose,
  dialog,
  login,
  register,
  shopOrigin,
  test,
} from "./journey";

test.use({ actionTimeout: 12000 });
test.skip(!adminPassword, "Requires the isolated administrator");

test("reversible inventory movements, listing filters, and price and brand retries retain the original amount", async ({
  page,
}) => {
  test.setTimeout(110000);
  const brandUrl = "**/v1/admin/brands*";
  const pricingUrl = "**/v1/admin/skus/price-preview";
  const interrupt = async (url: string) =>
    page.route(url, (route) => route.fulfill({ status: 408, json: { detail: "timeout" } }));
  await interrupt(brandUrl);
  await login(page, "/catalog");
  const main = page.locator("main");
  const retry = button(main, "重试");
  await expect(retry).toBeVisible({ timeout: 18000 });
  await page.unroute(brandUrl);
  await retry.click();
  await expect(retry).toBeHidden();
  for (const [label, choices] of [
    ["上架状态", ["仅看启用", "仅看停用", "全部状态"]],
    ["库存", ["低库存预警", "已售罄", "全部库存"]],
  ] as const) {
    const trigger = main.getByRole("combobox", { name: label, exact: true });
    for (const name of choices) {
      await choose(page, trigger, name);
      await expect(trigger).toContainText(name);
    }
  }
  const sku = "AF-DC-SDT-ROB-1";
  await main.getByLabel("搜索 SKU", { exact: true }).fill(sku);
  const row = main.getByRole("row").filter({ hasText: sku }).first();
  const modal = dialog(page);
  await button(row, /预览 SKU 图片/).click();
  await expect(modal.locator("img").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  const delta = modal.locator('input[name="delta"]');
  await button(row, "调库存").click();
  await expect(delta).toHaveAttribute("min", /^-\d+$/);
  const available = -Number(await delta.getAttribute("min"));
  await delta.fill("0");
  await button(modal, "确认调整").click();
  await expect(modal.getByRole("alert")).toContainText("请输入非零整数");
  await delta.fill(String(-available - 1));
  await expect(delta).toHaveCount(1);
  expect(await delta.evaluate((field: HTMLInputElement) => field.validity.valid)).toBe(false);
  await button(modal, "确认调整").click();
  await expect(modal).toBeVisible();
  for (const change of [3, -3]) {
    if (change < 0) await button(row, "调库存").click();
    await delta.fill(String(change));
    await modal.getByLabel("备注原因").fill("测试盘点并还原");
    if (change > 0) {
      // Simulate the warehouse losing its response after the adjustment committed.
      const endpoint = /\/v1\/admin\/skus\/\d+\/stock(?:\?.*)?$/;
      await page.route(
        endpoint,
        async (route) => {
          const committed = await route.fetch();
          expect(committed.ok()).toBe(true);
          await route.abort("failed");
        },
        { times: 1 },
      );
      const interrupted = page.waitForEvent("requestfailed", {
        predicate: (request) => endpoint.test(request.url()),
      });
      await button(modal, "确认调整").click();
      await interrupted;
      await expect(modal.getByRole("alert")).toBeVisible();
      await page.reload();
      await main.getByLabel("搜索 SKU", { exact: true }).fill(sku);
      await expect(
        row.getByRole("cell", { name: String(available + 3), exact: true }),
      ).toBeVisible();
      await button(row, "调库存").click();
      await delta.fill("3");
      await modal.getByLabel("备注原因").fill("测试盘点并还原");
    }
    await button(modal, "确认调整").click();
    await expect(modal).toBeHidden();
    await expect(
      row.getByRole("cell", { name: String(available + (change > 0 ? 3 : 0)), exact: true }),
    ).toBeVisible();
  }
  await interrupt(pricingUrl);
  await button(row, "编辑规格").click();
  const sale = modal.getByLabel(/销售价/);
  const value = await sale.inputValue();
  await expect(button(modal, "重试")).toBeVisible();
  await page.unroute(pricingUrl);
  await button(modal, "重试").click();
  await expect(button(modal, "重试")).toBeHidden();
  await modal.getByRole("radio", { name: /美元 USD/ }).click();
  await expect(sale).not.toHaveValue(value);
  await modal.getByRole("radio", { name: /港币 HKD/ }).click();
  await expect(sale).toHaveValue(value);
  const brand = modal.getByRole("combobox", { name: "品牌", exact: true });
  await choose(page, brand, /COHIBA/i);
  await expect(brand).toContainText(/COHIBA/i);
  await button(modal, "取消").click();
  await expect(modal).toBeHidden();
});

test("create, apply, edit and delete a fixed-value code, including free-shipping and percentage forms", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page, "/marketing");
  const code = `SAVE${randomUUID().slice(0, 8).toUpperCase()}`;
  const modal = dialog(page);
  const row = page.getByRole("row").filter({ hasText: code });
  await button(page, "新增优惠码").click();
  await modal.locator("input[name=code]").fill(code);
  await modal.locator("input[name=title]").fill("仅用于本地报价回归");
  const type = modal.getByRole("combobox", { name: "优惠类型" });
  const amount = modal.locator("input[name=value]");
  await amount.fill("100.01");
  await expect(amount).toHaveCount(1);
  expect(await amount.evaluate((field: HTMLInputElement) => field.validity.valid)).toBe(false);
  await choose(page, type, "免运费");
  await expect(amount).toHaveCount(0);
  await choose(page, type, "固定金额");
  await amount.fill("10.23");
  await modal.locator("input[name=threshold]").fill("100.01");
  await modal.locator("input[name=limit]").fill("2");
  await button(modal, "保存").click();
  await expect(row).toBeVisible();
  const buyer = await page.context().newPage();
  try {
    await buyer.goto(`${shopOrigin}/zh/products/oliva-serie-v-melanio-no-4`);
    await button(buyer.locator("main"), "加入购物袋").first().click();
    await button(buyer.getByRole("banner"), /购物袋/).click();
    await dialog(buyer).locator('a[href$="/checkout"]').click();
    const quote = buyer.locator("main aside");
    await expect(quote).toContainText("HK$");
    await quote.getByPlaceholder(/优惠码/).fill(code);
    await button(quote, "应用").click();
    await expect(quote).toContainText("-HK$10.23");
  } finally {
    await buyer.close();
  }
  await button(row, "编辑").click();
  await expect(amount).toHaveValue("10.23");
  await choose(page, type, "百分比折扣");
  await amount.fill("12.50");
  await choose(page, modal.getByRole("combobox", { name: "状态" }), "停用");
  await button(modal, "保存").click();
  await expect(modal).toBeHidden();
  await button(row, "编辑").click();
  await expect(amount).toHaveValue("12.50");
  await button(modal, "取消").click();
  await button(row, "删除").click();
  await button(modal, "确认删除优惠码").click();
  await expect(row).toHaveCount(0);
});

test("search and deactivate an empty test account, then remove it without touching purchasing accounts", async ({
  page,
}) => {
  test.setTimeout(70000);
  const { email } = await register(page);
  await login(page, "/customers");
  await page.getByLabel("搜索客户", { exact: true }).fill(email);
  const row = page.getByRole("row").filter({ hasText: email });
  const modal = dialog(page);
  await button(row, "档案").click();
  await modal.getByText("启用客户账户").click();
  await button(modal, "保存").click();
  await expect(modal).toBeHidden();
  await page.reload();
  await page.getByLabel("搜索客户", { exact: true }).fill(email);
  await button(row, "档案").click();
  await expect(modal.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await button(modal, "取消").click();
  await button(row, "删除").click();
  await expect(modal).toContainText(email);
  await button(modal, "确认删除客户").click();
  await expect(row).toHaveCount(0);
});
