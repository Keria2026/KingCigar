import { expect, type Locator, type Page } from "@playwright/test";
import { slideToConfirm } from "./checkout-helpers";
import { adminOrigin, button, choose, dialog, login, shopOrigin } from "./journey";
import { apiURL } from "./order-fixture";

export function requireLocalStack() {
  for (const endpoint of [
    adminOrigin,
    shopOrigin,
    apiURL,
    process.env.E2E_MAILPIT_URL ?? "http://localhost:18025",
  ]) {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(endpoint).hostname)) {
      throw new Error("This scenario runs only on a disposable local test stack.");
    }
  }
}

async function activate(page: Page, card: Locator, interrupted = false) {
  const modal = dialog(page);
  await button(card, "设为默认渠道").click();
  const slider = modal.getByRole("slider");
  const move = async () => {
    await slider.scrollIntoViewIfNeeded();
    await slideToConfirm(page, slider);
  };
  if (interrupted) {
    await page.route(
      "**/v1/admin/payment-providers/personal_im/activate",
      (r) => r.fulfill({ status: 409, json: { detail: "测试渠道切换冲突" } }),
      { times: 1 },
    );
    await move();
    await expect(page.getByText("测试渠道切换冲突", { exact: true }).first()).toBeVisible();
    await expect(modal).toBeVisible();
    await button(modal, "关闭弹窗").click();
    await button(card, "设为默认渠道").click();
  }
  await move();
  await expect(modal).toBeHidden();
  await expect(card.getByText("默认渠道", { exact: true })).toBeVisible();
}

export async function runWithManualPayment(page: Page, run: () => Promise<void>) {
  requireLocalStack();
  await login(page, "/payments");
  const manual = page.locator("section").filter({ hasText: "WhatsApp 人工收款" }).last();
  const demo = page.locator("section").filter({ hasText: "瑞士保税跨境收银台" }).last();
  const modal = dialog(page);
  await expect(demo.getByText("默认渠道", { exact: true })).toBeVisible();
  await expect(manual.getByText("停用", { exact: true })).toBeVisible();
  await button(manual, "编辑渠道").click();
  await button(modal, "取消").click();
  await button(manual, "编辑渠道").click();
  const mode = modal.getByRole("combobox", { name: "运行环境" });
  await choose(page, mode, "live");
  await choose(page, mode, "sandbox");
  await modal.getByPlaceholder("kingcigar_cs").fill("wharf_qa_only");
  await modal.getByPlaceholder("+41 79 000 00 00").fill("+1 202 555 0112");
  await modal.getByLabel("支持付款币种").fill("HKD,USD");
  await modal.getByRole("checkbox").check();
  await button(modal, "保存配置").click();
  await expect(modal).toBeHidden();
  await activate(page, manual, true);
  try {
    await run();
  } finally {
    await activate(page, demo);
    await button(manual, "编辑渠道").click();
    await modal.getByRole("checkbox").uncheck();
    await button(modal, "保存配置").click();
    await expect(manual.getByText("停用", { exact: true })).toBeVisible();
  }
}

/** Keep order details in the test browser. No chat app, email client or remote tab is opened. */
export async function verifyPaymentLinks(page: Page, number: string) {
  const links = page.locator('main a[href^="https://t.me/"],main a[href^="https://wa.me/"]');
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) {
    const url = new URL((await link.getAttribute("href")) ?? "");
    expect(url.host + url.pathname).toBe(
      url.host === "t.me" ? "t.me/wharf_qa_only" : "wa.me/12025550112",
    );
    expect(url.searchParams.get("text")).toContain(number);
    await link.evaluate((element) =>
      element.addEventListener("click", (e) => e.preventDefault(), { once: true }),
    );
    await link.click();
  }
}
