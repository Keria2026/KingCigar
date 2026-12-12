import { expect } from "@playwright/test";
import { adminPassword, button, choose, dialog, login, test } from "./journey";
import { api, checkoutFixture } from "./order-fixture";

test.use({ actionTimeout: 15000 });
test.skip(!adminPassword, "Requires the isolated administrator");

test("orders inbox recovers from a failed detail request, cancels unpaid orders and clears them through both entry points", async ({
  page,
}) => {
  test.setTimeout(110000);
  const slug = "oliva-serie-v-melanio-no-4";
  const first = await checkoutFixture({ slug });
  const second = await checkoutFixture({ slug, currency: "USD" });
  const { data: held } = await api.GET("/v1/products/{slug}", { params: { path: { slug } } });
  expect(held?.sku.available_stock).toBe(first.sku.available_stock - 2);
  await login(page, "/orders");
  const main = page.locator("main");
  const search = main.getByLabel("搜索订单", { exact: true });
  const tabs = main.getByRole("radiogroup", { name: "按订单状态筛选" }).getByRole("radio");
  await expect(tabs).toHaveCount(8);
  for (const tab of [...(await tabs.all()).slice(1), tabs.first()]) {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-checked", "true");
  }
  const modal = dialog(page);
  for (const { number } of [first, second]) {
    await search.fill(number);
    const row = main.getByRole("row").filter({ hasText: number }).first();
    await expect(row).toContainText("待付款");
    const route = `**/v1/admin/orders/${number}`;
    if (number === first.number) {
      await page.route(route, (r) => r.fulfill({ status: 408, json: { detail: "timeout" } }));
      await row.locator('button[aria-haspopup="dialog"]').filter({ hasText: number }).click();
      const retry = button(modal, "重试");
      await expect(retry).toBeVisible({ timeout: 18000 });
      await page.unroute(route);
      await retry.click();
      await expect(modal).toContainText("仅用于日常回归");
      await button(modal, "取消").click();
      await expect(modal).toBeHidden();
      await button(row, "处理").click();
      await button(modal, "关闭弹窗").click();
      await expect(modal).toBeHidden();
    }
    await button(row, "处理").click();
    await expect(modal).toContainText(number);
    await expect(button(modal, "删除作废单")).toHaveCount(0);
    await choose(page, modal.getByRole("combobox", { name: "订单状态" }), "已取消");
    await modal.getByLabel("承运商").fill("Swiss Post");
    await modal.getByLabel("操作备注").fill("顾客取消未付款订单");
    if (number === first.number) {
      await page.route(route, (r) => r.abort("failed"), { times: 1 });
      await button(modal, "保存订单").click();
      await expect(modal.getByRole("alert")).toContainText("未收到保存结果");
      await expect(modal.getByLabel("操作备注")).toHaveValue("顾客取消未付款订单");
      await expect(row).toContainText("待付款");
    }
    await button(modal, "保存订单").click();
    await expect(modal).toBeHidden();
    await expect(row).toContainText("已取消");
    if (number === first.number) {
      await button(row, "处理").click();
      await button(modal, "删除作废单").click();
      await button(modal, "算了").click();
      await button(modal, "删除作废单").click();
      await page.route(route, (r) => r.abort("failed"), { times: 1 });
      await button(modal, "确认永久删除").click();
      await expect(modal.getByRole("alert")).toContainText("未收到删除结果");
      await button(modal, "删除作废单").click();
      await button(modal, "确认永久删除").click();
    } else {
      await button(row, "删除").click();
      await expect(modal).toContainText(number);
      await button(modal, "确认删除作废单").click();
    }
    await expect(modal).toBeHidden();
    await expect(row).toHaveCount(0);
  }
  const { data: released } = await api.GET("/v1/products/{slug}", { params: { path: { slug } } });
  expect(released?.sku.available_stock).toBe(first.sku.available_stock);
});
