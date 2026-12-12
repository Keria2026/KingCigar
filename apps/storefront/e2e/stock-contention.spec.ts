import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import {
  adminOrigin,
  adminPassword,
  button,
  choose,
  dialog,
  login,
  shippingAddress,
  shopOrigin,
  test,
} from "./journey";
import { requireLocalStack } from "./manual-gateway";
import { api } from "./order-fixture";

const viewports = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [1366, 768],
] as const;
const bag = (page: Page) => button(page.getByRole("banner"), /购物袋/).first();
const submit = (page: Page) => page.locator('main button[type="submit"]');

async function placeOrder(page: Page, touch: boolean) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/v1/orders" && r.request().method() === "POST",
    ),
    touch ? submit(page).tap() : submit(page).click(),
  ]);
  return response;
}

async function cancelReservation(admin: Page, buyer: Page) {
  const number = buyer.locator("main dl dd.font-mono");
  await expect(number).toHaveText(/^KC-/);
  await expect(bag(buyer)).toHaveAccessibleName(/\(0\)$/);
  await admin.goto(`${adminOrigin}/orders`);
  const search = admin.getByLabel("搜索订单", { exact: true });
  const reference = ((await number.textContent()) ?? "").trim();
  await search.fill(reference);
  const row = admin.getByRole("row").filter({ hasText: reference }).first();
  await expect(row).toContainText("待付款");
  await button(row, "处理").click();
  const modal = dialog(admin);
  await choose(admin, modal.getByRole("combobox", { name: "订单状态" }), "已取消");
  await modal.getByLabel("操作备注").fill("取消占用，核对并发库存");
  await button(modal, "保存订单").click();
  await expect(modal).toBeHidden();
  await expect(row).toContainText("已取消");
  return reference;
}

test("four buyers race for one unit, retain their input on conflict and retry after cancellation", async ({
  page: admin,
  browser,
}, info) => {
  test.skip(!adminPassword, "Requires a disposable administrator");
  test.setTimeout(200_000);
  requireLocalStack();
  const sku = `RACE-${randomUUID().slice(0, 8).toUpperCase()}`;
  await login(admin, "/brands");
  await admin
    .getByRole("row")
    .filter({ has: admin.getByText("Davidoff", { exact: true }) })
    .getByRole("link", { name: "查看 SKU" })
    .click();
  await button(admin, "新增 SKU").click();
  const editor = dialog(admin);
  await editor.getByLabel("SKU 展示名称").fill(sku);
  await editor.getByLabel(/SKU 编码/).fill(sku);
  await editor.getByLabel(/销售价/).fill("88.00");
  await editor.getByLabel(/采购成本/).fill("22.00");
  await editor.getByLabel("可售库存").fill("1");
  await editor.getByLabel("预警阈值").fill("0");
  await button(editor, "保存 SKU 规格").click();
  await expect(editor).toBeHidden();

  const buyers: Page[] = [];
  const errors: string[] = [];
  let slug = "";
  const stock = async () => {
    const result = await api.GET("/v1/products/{slug}", { params: { path: { slug } } });
    return result.data?.sku.available_stock;
  };
  try {
    for (const [i, [width, height]] of viewports.entries()) {
      const mobile = i < 2;
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
      });
      buyers.push(page);
      page.setDefaultTimeout(20_000);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 500) errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
      });
      await page.goto(`${shopOrigin}/zh/shop?q=${sku}`);
      if (i % 2)
        await choose(
          page,
          page.getByRole("banner").getByRole("combobox", { name: "计价币种" }),
          /USD/,
        );
      const card = page.locator("article").filter({ hasText: sku }).first();
      await expect(card).toContainText(i % 2 ? "US$" : "HK$");
      await card.locator("h3 a").click();
      await expect(button(page, "增加数量")).toBeDisabled();
      slug = new URL(page.url()).pathname.split("/").at(-1) ?? "";
      await button(page, "加入购物袋").first().click();
      await bag(page).click();
      await dialog(page).locator('a[href$="/checkout"]').click();
      await page.locator("main input[type=email]").fill(`${sku}-${i}@example.test`);
      await shippingAddress(page);
      await expect(submit(page)).toBeEnabled();
      await submit(page).scrollIntoViewIfNeeded();
    }
    expect(await stock()).toBe(1);
    // Hold only the first real POST from each browser until all four have
    // submitted the same last unit. Never replace a server response.
    const pending: Array<() => void> = [];
    await Promise.all(
      buyers.map((page) =>
        page.route(
          "**/v1/orders",
          async (route) => {
            await new Promise<void>((resolve) => {
              pending.push(resolve);
              if (pending.length === buyers.length) for (const resume of pending) resume();
            });
            await route.continue();
          },
          { times: 1 },
        ),
      ),
    );
    const attempts = await Promise.all(
      buyers.map(async (page, i) => ({
        page,
        index: i,
        response: await placeOrder(page, i < 2),
      })),
    );
    const codes = attempts.map((a) => a.response.status());
    expect([...codes].sort()).toEqual([201, 409, 409, 409]);
    const keys = attempts.map((a) => a.response.request().headers()["idempotency-key"]);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(4);
    expect(await stock()).toBe(0);
    const first = attempts.find((a) => a.response.status() === 201);
    if (!first) throw new Error("No reservation was created");
    for (const { page, index, response } of attempts) {
      if (response.ok()) continue;
      await expect(bag(page)).toHaveAccessibleName(/\(1\)$/);
      await expect(page.locator("main [role=alert]").first()).toHaveText(/库存不足.*购物袋.*重试/);
      await expect(page.locator("main input[type=email]")).toHaveValue(
        `${sku}-${index}@example.test`,
      );
      await expect(page.getByPlaceholder(/街道/)).toHaveValue("测试路 8 号");
    }
    const retry = attempts.find((a) => a.index % 2 !== first.index % 2);
    if (!retry) throw new Error("Missing alternate currency buyer");
    await retry.page.screenshot({ path: info.outputPath("stock-conflict.png") });
    const released = await cancelReservation(admin, first.page);
    expect(await stock()).toBe(1);
    const accepted = await placeOrder(retry.page, retry.index < 2);
    expect(accepted.status()).toBe(201);
    expect(await stock()).toBe(0);
    expect(await cancelReservation(admin, retry.page)).not.toBe(released);
    expect(await stock()).toBe(1);
    expect(errors).toEqual([]);
    await writeFile(
      info.outputPath("contention.json"),
      JSON.stringify({ sku, viewports, codes, retry: accepted.status() }),
    );
  } finally {
    await Promise.all(buyers.map((page) => page.close()));
  }
});
