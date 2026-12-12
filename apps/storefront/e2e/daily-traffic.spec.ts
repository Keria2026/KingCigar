import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import { createApiClient } from "@repo/api-client";
import { slideToConfirm } from "./checkout-helpers";
import {
  adminOrigin,
  adminPassword,
  button,
  choose,
  dialog,
  shippingAddress,
  test,
} from "./journey";
import { requireLocalStack } from "./manual-gateway";

// Opt in on the disposable stack. Each test gets its own cookies, storage and
// browser context. Keep writes to the seeded SKU below its inventory of 80.
const visitors = Number(process.env.E2E_DAILY_USERS ?? 0);
if (!Number.isInteger(visitors) || visitors < 0 || visitors > 384) {
  throw new Error("E2E_DAILY_USERS must be an integer between 0 and 384");
}

const devices = [
  [320, 568],
  [360, 800],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
] as const;
const languages = ["zh", "en", "ja", "ko"] as const;
const cases = [
  "find an SKU by name",
  "save, revisit and remove",
  "change currency and language",
  "browse by origin",
  "adjust the bag and validate checkout",
  "sort and recover from no matches",
  "open an offer and return to all products",
  "place, pay and verify a guest order",
] as const;

// A local, production-mode API rejects demo payments. One test operator per
// worker confirms the manual receipts through the same authenticated endpoint
// as the admin UI. The browser tests for both gateways also exercise that UI.
async function localOperator() {
  requireLocalStack();
  const origin = process.env.E2E_LOCAL_CORS_ORIGIN ?? adminOrigin;
  const login = await createApiClient(adminOrigin, {
    headers: { Origin: origin },
    redirect: "error",
  }).POST("/v1/auth/admin/login", {
    body: { email: "admin@cigarharbor.example", password: adminPassword },
  });
  if (!login.data) throw new Error(`Local operator login failed (${login.response.status})`);
  return createApiClient(adminOrigin, {
    headers: { Origin: origin, Authorization: `Bearer ${login.data.token}` },
    redirect: "error",
  });
}
let operator: Awaited<ReturnType<typeof localOperator>> | undefined;

async function guestOrder(page: Page, usd: boolean, press: (element: Locator) => Promise<void>) {
  const main = page.locator("main");
  const email = `visitor-${randomUUID()}@example.test`;
  const due = main.getByText("应付合计", { exact: true }).locator("..").locator("dd");
  await expect(due).toContainText(usd ? "US$" : "HK$");
  await main.locator("input[type=email]").fill(email);
  await shippingAddress(page);
  const total = ((await due.textContent()) ?? "").trim();
  const submit = main.locator("button[type=submit]");
  await expect(submit).toBeEnabled();
  const created = page.waitForResponse(
    (res) => res.url().endsWith("/v1/orders") && res.request().method() === "POST",
  );
  await press(submit);
  expect((await created).ok()).toBe(true);
  const receipt = main.locator("dl");
  await expect(receipt).toContainText("待付款");
  await expect(receipt).toContainText(total);
  const number = ((await receipt.locator("dd.font-mono").textContent()) ?? "").trim();
  expect(number).toMatch(/^KC-/);
  await press(main.getByRole("link", { name: /前往订单追踪页/ }));
  await expect(page).toHaveURL(new RegExp(`order=${number}`));
  const slider = main.getByRole("slider");
  await expect(main).toContainText(total);
  if (process.env.E2E_MANUAL_IM === "1") {
    await expect(main.getByRole("link", { name: /Telegram 联系客服/ })).toBeVisible();
    await expect(slider).toHaveCount(0);
    operator ??= await localOperator();
    const paid = await operator.PATCH("/v1/admin/orders/{order_number}", {
      params: { path: { order_number: number } },
      body: { status: "paid", tracking_number: "", tracking_carrier: "", note: "隔离环境收款测试" },
    });
    expect(paid.response.ok).toBe(true);
    await press(button(main, "查询订单状态"));
  } else {
    await expect(slider).toBeVisible();
    await slider.scrollIntoViewIfNeeded();
    await slideToConfirm(page, slider);
  }
  await expect(main).toContainText("已付款");
  await page.reload();
  await expect(main).toContainText("已付款");
  await expect(main).toContainText(total);
  await expect(slider).toHaveCount(0);
}

test.describe.configure({ mode: "parallel" });

for (let index = 0; index < visitors; index++) {
  const group = Math.floor(index / cases.length);
  const scenario = index % cases.length;
  const [width, height] = devices[group % devices.length] ?? devices[0];
  const touch = width < 1024;
  const pass = Math.floor(group / devices.length);
  const usd = (group + pass) % 2 === 1;
  const locale = languages[(group + pass) % languages.length] ?? "zh";
  test.describe(`visitor ${index + 1} · ${width}×${height}`, () => {
    test.use({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: pass % 2 ? "reduce" : "no-preference",
      locale: "zh-CN",
      actionTimeout: 18000,
    });
    test(cases[scenario] ?? "visitor", async ({ page }) => {
      requireLocalStack();
      test.setTimeout(100000);
      const badResponses: string[] = [];
      page.on("response", (res) => {
        if (
          res.status() >= 400 &&
          ["document", "xhr", "fetch"].includes(res.request().resourceType())
        )
          badResponses.push(`${res.status()} ${new URL(res.url()).pathname}`);
      });
      const press = (element: Locator) => (touch ? element.tap() : element.click());
      const header = page.getByRole("banner");
      const item = page.locator("main article").first();
      const quick = button(item, "快速预览");
      const bag = button(header, /购物袋/);
      const popup = dialog(page);
      const money = header.getByRole("combobox", { name: "计价币种" });
      const start = "/zh/shop?q=AF-DC-SDT-ROB-1";

      if (scenario === 0) {
        await page.goto(`/${locale}`);
        const search = header.getByRole("search");
        await search.getByRole("searchbox").fill(pass % 2 ? "Oliva" : "Cohiba");
        const product = search.locator('a[href*="/products/"]').first();
        await expect(product).toContainText("HK$");
        await press(product);
        await expect(page).toHaveURL(new RegExp(`/${locale}/products/`));
        await expect(page.locator("main")).toContainText("HK$");
      } else if (scenario === 1) {
        await page.goto(start);
        const heart = item.getByRole("button", { name: /收藏/ });
        await expect(heart).toHaveAttribute("aria-pressed", "false");
        await press(heart);
        await expect(heart).toHaveAttribute("aria-pressed", "true");
        await press(header.getByRole("link", { name: "收藏" }));
        await expect(page).toHaveURL(/wishlist/);
        await page.reload();
        await expect(page.locator("main article")).toHaveCount(1);
        await expect(heart).toHaveAttribute("aria-pressed", "true");
        await press(heart);
        await expect(page.locator("main article")).toHaveCount(0);
      } else if (scenario === 2) {
        await page.goto(start);
        await expect(money).toContainText("HKD");
        await choose(page, money, /USD/);
        await expect(item).toContainText("US$");
        await press(header.locator('button[aria-label^="Language:"]'));
        const language = locale === "zh" ? "en" : locale;
        await press(header.locator(`a[hreflang="${language}"]`));
        await expect(page).toHaveURL(new RegExp(`/${language}/shop.*AF-DC-SDT-ROB-1`));
        await page.reload();
        await expect(item).toContainText("US$");
        await expect(item).not.toContainText("HK$");
      } else if (scenario === 3 || scenario === 6) {
        await page.goto("/zh");
        const openMenu = async () => {
          const trigger = button(header, "Toggle navigation menu");
          if (await trigger.isVisible()) {
            await press(trigger);
            return page.getByRole("navigation", { name: "Mobile navigation" });
          }
          return page.getByRole("navigation", { name: "Primary navigation" });
        };
        const menu = await openMenu();
        if (scenario === 3) {
          await press(button(menu, "产区"));
          await press(header.locator('a[href$="origin=CU"]:visible').first());
          await expect(page).toHaveURL(/origin=CU/);
          await expect(page.getByRole("heading", { level: 1 })).toHaveText("古巴");
          await expect(item).toBeVisible();
        } else {
          await press(menu.getByRole("link", { name: usd ? "惊喜促销" : "最新上架" }));
          await expect(page).toHaveURL(usd ? /on_sale=1/ : /new=1/);
          await expect(page.locator("main .shop-heading")).toBeVisible();
        }
        await press((await openMenu()).getByRole("link", { name: "全部商品", exact: true }));
        await expect(page).toHaveURL(/\/zh\/shop$/);
        await expect(item).toBeVisible();
      } else if (scenario === 5) {
        await page.goto(`/zh/shop?q=nonexistent-${index}`);
        await expect(page.getByText("未找到符合当前筛选条件的雪茄")).toBeVisible();
        await press(button(page, "重置筛选").first());
        await expect(page).toHaveURL(/\/zh\/shop$/);
        await choose(page, page.getByRole("combobox", { name: "排序方式" }), "按价格由低到高");
        await expect(page).toHaveURL(/sort=price_asc/);
        await expect(item).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(/\/zh\/shop$/);
      } else {
        await page.goto(start);
        await expect(bag).toHaveAccessibleName(/0/);
        await expect(money).toContainText("HKD");
        if (usd) await choose(page, money, /USD/);
        await expect(item).toContainText(usd ? "US$" : "HK$");
        await press(quick);
        await expect(popup).toContainText("AF-DC-SDT-ROB-1");
        await press(button(popup, "加入购物袋"));
        await expect(popup).toBeHidden();
        await expect(bag).toHaveAccessibleName(/1/);
        await press(bag);
        await expect(popup.getByRole("toolbar")).toHaveText("1");
        if (scenario === 4) {
          await press(button(popup, "增加数量"));
          await expect(popup.getByRole("toolbar")).toHaveText("2");
          await press(button(popup, "减少数量"));
          await expect(popup.getByRole("toolbar")).toHaveText("1");
        }
        await press(popup.locator('a[href$="/checkout"]'));
        await expect(page).toHaveURL(/checkout/);
        if (scenario === 7) {
          await guestOrder(page, usd, press);
        } else {
          const submit = page.locator("main button[type=submit]");
          await expect(submit).toBeEnabled();
          await press(submit);
          await expect(page.locator("main input:invalid").first()).toBeVisible();
          await expect(page).toHaveURL(/checkout/);
        }
      }
      expect(badResponses).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
    });
  });
}
