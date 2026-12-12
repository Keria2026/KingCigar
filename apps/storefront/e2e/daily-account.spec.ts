import { expect } from "@playwright/test";
import { slideToConfirm } from "./checkout-helpers";
import { button, choose, dialog, register, shippingAddress, test } from "./journey";

test("a returning customer recovers after an interrupted history request and an incorrect password", async ({
  page,
}) => {
  const { email, password } = await register(page);
  const main = page.locator("main");
  await main.locator('a[href="/zh/shop"]').first().click();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  await page.route(/\/v1\/customer\/orders(?:\?.*)?$/, (route) =>
    route.fulfill({ status: 408, json: { detail: "timeout" } }),
  );
  await page.getByRole("banner").locator('a[href$="/account"]:visible').click();
  await expect(button(main, "重试")).toBeVisible({ timeout: 20000 });
  await page.unroute(/\/v1\/customer\/orders(?:\?.*)?$/);
  await button(main, "重试").click();
  await expect(main).toContainText("暂无订单记录");
  await button(main, "退出登录").click();
  await expect(main.locator("#account-password")).toBeEditable();
  await main.locator('a[href$="?mode=register"]').click();
  await main.getByRole("link", { name: "去登录" }).click();
  await main.locator("[name=email]").fill(email);
  await main.locator("#account-password").fill(`${password}-typo`);
  const submit = main.locator('button[type="submit"]');
  const rejected = page.waitForResponse(
    (r) => r.url().endsWith("/v1/auth/customer/login") && r.request().method() === "POST",
  );
  await submit.click();
  expect((await rejected).status()).toBe(401);
  await main.locator("#account-password").fill(password);
  await submit.click();
  await expect(main).toContainText("暂无订单记录");
  await button(main, "退出登录").click();
  await page.reload();
  await expect(main.locator("#account-password")).toBeVisible();
});

test("switching tiers and destinations, paying from tracking, cancelling and submitting an exchange", async ({
  page,
}) => {
  test.setTimeout(100000);
  const { email } = await register(page);
  const main = page.locator("main");
  await page.goto("/zh/products/oliva-serie-v-melanio-no-4");
  const tiers = main.locator(".kc-tabs-rail [role=radio]");
  await expect(tiers).toHaveCount(5);
  for (const i of [1, 2, 3, 4, 0]) {
    await tiers.nth(i).click();
    await expect(tiers.nth(i)).toHaveAttribute("aria-checked", "true");
  }
  await button(main, "加入购物袋").first().click();
  await button(page.getByRole("banner"), /购物袋/).click();
  await dialog(page).locator('a[href$="/checkout"]').click();
  await expect(main.locator("input[type=email]")).toHaveValue(email);
  await expect(main.locator("input[type=email]")).not.toBeEditable();
  const country = main.getByRole("combobox", { name: "收货国家/地区" });
  for (const code of ["HK", "MO", "TW", "CH", "SG", "CN"]) {
    const option = new RegExp(`\\(${code}\\b`);
    await choose(page, country, option);
    await expect(country).toContainText(option);
  }
  await shippingAddress(page);
  const summary = main.locator("dl");
  const due = main.getByText("应付合计", { exact: true }).locator("..").locator("dd");
  await expect(due).toContainText("HK$");
  const total = (await due.textContent())?.trim() ?? "";
  await main.locator('button[type="submit"]').click();
  await expect(summary).toContainText("待付款");
  await expect(summary).toContainText(total);
  const number = (await summary.locator("dd.font-mono").textContent())?.trim() ?? "";
  expect(number).toMatch(/^KC-/);
  await main.getByRole("link", { name: /前往订单追踪页/ }).click();
  await expect(main.getByRole("slider")).toBeVisible();
  const search = button(main, "查询订单状态");
  await main.locator('input[type="email"]').fill("unrelated@example.test");
  await search.click();
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(main.getByRole("slider")).toHaveCount(0);
  await main.getByPlaceholder("KC-20261206-XXXXXX").fill(` ${number} `);
  await main.locator("input[type=email]").fill(email);
  await search.click();
  const slider = main.getByRole("slider");
  await expect(slider).toBeVisible();
  await expect(main).toContainText(total);
  await slider.scrollIntoViewIfNeeded();
  await slideToConfirm(page, slider);
  await expect(main).toContainText("已付款");
  await expect(slider).toHaveCount(0);
  await page.goto("/zh/account");
  const orderLink = main.getByRole("link", { name: new RegExp(number) });
  await orderLink.click();
  await expect(page).toHaveURL(new RegExp(`order=${number}`));
  await expect(main).toContainText("已付款");
  await page.goBack();
  await button(main, "申请退换货售后").click();
  const kind = main.getByRole("combobox", { name: "售后类型" });
  await choose(page, kind, "换货");
  const reason = main.getByPlaceholder(/外盒/);
  await reason.fill("测试取消后不应保留");
  await button(main, "取消").click();
  await expect(reason).toBeHidden();
  await button(main, "申请退换货售后").click();
  await expect(reason).toHaveValue("");
  await expect(kind).toContainText("退款");
  await choose(page, kind, "换货");
  await reason.fill("外盒压坏了，请更换一件同款");
  await button(main, "提交售后申请").click();
  await expect(main).toContainText("关联售后单");
  await expect(main).toContainText("换货");
  await expect(button(main, "申请退换货售后")).toHaveCount(0);
  await page.reload();
  await expect(main).toContainText("关联售后单");
});
