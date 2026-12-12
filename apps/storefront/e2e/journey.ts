import { randomUUID } from "node:crypto";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { fetchVerificationCodeFromMailpit } from "./checkout-helpers";

export const adminOrigin = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
export const shopOrigin = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
export const adminPassword = process.env.PRIMARY_ADMIN_PASSWORD ?? "";

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (
        response.status() >= 500 &&
        ["document", "xhr", "fetch"].includes(response.request().resourceType())
      ) {
        errors.push(`${response.status()} ${url.pathname}`);
      }
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

export function label(name: string | RegExp) {
  return { name, exact: typeof name === "string" };
}

export const button = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole("button", label(name));
export const dialog = (page: Page) => page.locator("dialog[open]").last();

export async function choose(page: Page, trigger: Locator, name: string | RegExp) {
  await trigger.click();
  await page.getByRole("option", label(name)).click();
}

export async function login(
  page: Page,
  path: string,
  email = "admin@cigarharbor.example",
  password = adminPassword,
) {
  await page.goto(adminOrigin + path);
  await page.getByLabel("邮箱地址").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await button(page, "安全登录").click();
  await expect(page.locator('input[name="password"]')).toHaveCount(0);
}

export async function addPartner(page: Page, parent?: string) {
  const code = `DS${randomUUID().slice(0, 8).toUpperCase()}`;
  const email = `${code.toLowerCase()}@example.test`;
  const password = randomUUID();
  const form = dialog(page);
  await button(page, "新增代理账号").click();
  await form.locator("[name=name]").fill(code);
  await form.locator("[name=email]").fill(email);
  await form.locator("[name=password]").fill(password);
  await form.locator("[name=code]").fill(code);
  if (parent) await choose(page, form.getByRole("combobox", { name: "上级代理" }), parent);
  await form.locator("[name=direct]").fill(parent ? "5" : "20");
  await button(form, "创建代理").click();
  await expect(form).toBeHidden();
  const row = page
    .getByRole("row")
    .filter({ has: page.getByText(code, { exact: true }) })
    .first();
  await expect(row).toBeVisible();
  return { code, email, password, row };
}

export async function register(page: Page) {
  const email = `journey-${randomUUID()}@example.test`;
  const password = randomUUID();
  await page.goto("/zh/account");
  await page.locator('main a[href$="?mode=register"]').click();
  await page.locator('input[name="name"]').fill("新顾客");
  await page.locator('input[name="email"]').fill(email);
  await button(page, "发送验证码").click();
  await expect(page.locator("#account-verification-help")).toContainText("验证码已发送");
  await page
    .locator('input[name="verification_code"]')
    .fill(await fetchVerificationCodeFromMailpit(email));
  await page.locator("#account-password").fill(password);
  await button(page, "创建账户").click();
  await expect(page.getByText("暂无订单记录")).toBeVisible();
  return { email, password };
}

export async function shippingAddress(page: Page) {
  await page.getByPlaceholder("收件人真实姓名").fill("模拟顾客");
  await page.getByPlaceholder("+86 138 0000 0000").fill("+86 13900000000");
  await page.getByPlaceholder(/上海市/).fill("浙江省");
  await page.getByPlaceholder(/静安区/).fill("杭州市");
  await page.getByPlaceholder(/200040/).fill("310000");
  await page.getByPlaceholder(/街道/).fill("测试路 8 号");
  await page.locator("main textarea[placeholder]").fill("分箱配送，请保护纸盒边角。");
}
