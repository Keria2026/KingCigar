import { expect, type Page } from "@playwright/test";
import {
  adminOrigin,
  adminPassword,
  button,
  choose,
  dialog,
  login,
  shopOrigin,
  test,
} from "./journey";

test.use({ actionTimeout: 12000 });
test.skip(!adminPassword, "Requires the isolated administrator");

async function navigate(page: Page, path: string) {
  await page.locator(`#admin-nav a[href="${path}"]`).click();
  await expect(page).toHaveURL(adminOrigin + path);
}

test("switch workspaces, open each help dialog, visit the public site and sign out on a phone", async ({
  page,
}) => {
  test.setTimeout(140000);
  await page.goto(adminOrigin);
  await page.getByRole("link", { name: "前往代理分销工作台" }).click();
  await expect(page).toHaveURL(/\/partner/);
  await page.getByRole("link", { name: "切换到管理员后台入口" }).click();
  await expect(page).toHaveURL(`${adminOrigin}/`);
  await login(page, "/");
  await expect(page.locator("#admin-nav")).toBeVisible();
  const pathList = await page
    .locator("#admin-nav a")
    .evaluateAll((links) =>
      links.map((link) => new URL((link as HTMLAnchorElement).href).pathname),
    );
  expect(new Set(pathList).size).toBeGreaterThanOrEqual(12);
  for (const path of pathList) {
    await test.step(path, async () => {
      await navigate(page, path);
      const guide = button(page.locator("main"), /使用说明$/);
      if (path === "/reports") {
        await expect(page.locator(".report-range")).toBeVisible();
        return;
      }
      await guide.first().click();
      await expect(dialog(page)).toContainText("怎么用");
      await expect(dialog(page)).toContainText("会影响什么");
      if (path === "/orders") await page.keyboard.press("Escape");
      else if (path === "/agents") await button(dialog(page), "关闭弹窗").click();
      else await button(dialog(page), "知道了").click();
      await expect(dialog(page)).toBeHidden();
    });
  }
  await page.getByRole("radio", { name: "EN", exact: true }).click();
  await expect(button(page, "Sign out")).toBeVisible();
  await page.getByRole("radio", { name: "中文", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = button(page, "菜单");
  await menu.click();
  await expect(page.locator("#admin-nav")).toBeVisible();
  const open = page.waitForEvent("popup");
  await page.locator(`aside a[href="${shopOrigin}/zh"]`).click();
  const storefront = await open;
  try {
    await expect(storefront.getByRole("banner")).toBeVisible();
  } finally {
    await storefront.close();
  }
  await navigate(page, "/orders");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await button(page, "退出").click();
  await expect(button(page, "安全登录")).toBeVisible();
  await page.reload();
  await expect(button(page, "安全登录")).toBeVisible();
});

test("dashboard shortcuts, keyboard sorting, audit filters, and retries after an unavailable API", async ({
  page,
}) => {
  test.setTimeout(95000);
  await login(page, "/");
  const retry = button(page, "重试");
  const interrupt = async (url: string) => {
    await page.route(url, (route) =>
      route.fulfill({ status: 408, json: { detail: "request timed out" } }),
    );
    await page.reload();
    await expect(retry).toBeVisible({ timeout: 20000 });
    await page.unroute(url);
    await retry.click();
    await expect(retry).toBeHidden();
  };
  await interrupt("**/v1/admin/me");
  await page.getByRole("link", { name: "管理库存" }).click();
  await expect(page).toHaveURL(/catalog.*stock=low/);
  await navigate(page, "/");
  await page.getByRole("link", { name: "查看全部订单" }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await navigate(page, "/catalog");
  const column = page.locator("main thead button").first();
  await column.press("Enter");
  const reset = button(page, "重置排序");
  await expect(reset).toBeVisible();
  await column.click();
  await reset.click();
  await expect(reset).toBeHidden();
  await navigate(page, "/audit");
  await interrupt("**/v1/admin/audit-logs*");
  const filter = page.getByRole("combobox", { name: "操作对象" });
  await choose(page, filter, "订单");
  await expect(filter).toContainText("订单");
  const search = page.getByLabel("搜索记录", { exact: true });
  await search.fill("no-such-audit-entry-873681");
  await expect(page.getByText("没有匹配的操作记录")).toBeVisible();
  await search.press("ControlOrMeta+a");
  await search.press("Backspace");
  await expect(search).toHaveValue("");
  await choose(page, filter, "全部操作对象");
  await expect(filter).toContainText("全部操作对象");
  await search.pressSequentially("order-42");
  await expect(search).toHaveValue("order-42");
  await search.clear();
  await expect(search).toHaveValue("");
});

test("daily, weekly and monthly reports support scrubbing, both rankings and both directions", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page, "/reports");
  const main = page.locator("main");
  const current = page.locator(".report-range");
  const previous = button(main, "上一期");
  const next = button(main, "下一期");
  for (const [period, quick] of [
    ["周报", "本周"],
    ["月报", "本月"],
    ["日报", "今天"],
  ] as const) {
    await main.getByRole("radio", { name: period }).click();
    await button(main, /选择报表日期/).click();
    await button(page.getByRole("dialog", { name: "选择报表日期" }), quick).click();
    await expect(next).toBeDisabled();
    await expect(current).toBeVisible();
    const initial = await current.textContent();
    await previous.click();
    await expect(next).toBeEnabled();
    await expect(current).toBeVisible();
    await expect(current).not.toHaveText(initial ?? "");
    await next.click();
    await expect(current).toHaveText(initial ?? "");
  }
  await main.getByRole("radio", { name: "月报" }).click();
  await button(main, /选择报表日期/).click();
  const calendar = page.getByRole("dialog", { name: "选择报表日期" });
  await button(calendar, "上一年").click();
  await button(calendar, "下一年").click();
  await expect(button(calendar, "下一年")).toBeDisabled();
  await button(calendar, "本月").click();
  await main.getByText("统计口径与比较期间", { exact: true }).click();
  await expect(main.locator("details[open]")).toHaveCount(1);
  for (const name of ["利润", "成交单量", "销售额", "品牌", "SKU", "低周转", "高周转"]) {
    const radio = main.getByRole("radio", { name, exact: true });
    await radio.click();
    await expect(radio).toHaveAttribute("aria-checked", "true");
  }
  const slider = main.getByRole("slider", { name: "查看趋势数据点" });
  await slider.hover({ position: { x: 25, y: 9 } });
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await slider.press("End");
  await expect(slider).toHaveValue((await slider.getAttribute("max")) ?? "");
});
