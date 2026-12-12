import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

const adminURL = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";

async function login(page: Page, path: string, email: string, password: string) {
  await page.goto(adminURL + path);
  await page.getByLabel("邮箱地址").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
}

test("three levels of partners can allocate their own budget but cannot over-allocate", async ({
  page,
  browser,
}) => {
  const password = process.env.PRIMARY_ADMIN_PASSWORD;
  test.skip(!password, "Requires the test administrator");
  test.setTimeout(120_000);
  const id = randomUUID().slice(0, 8).toUpperCase();
  const secret = randomUUID();
  const code = (level: number) => `QA${level}${id}`;
  const email = (level: number) => `${code(level).toLowerCase()}@example.test`;
  const partner = await browser.newPage();
  const partnerPageErrors: string[] = [];
  partner.on("pageerror", (error) => partnerPageErrors.push(error.message));
  try {
    await login(page, "/agents", "admin@cigarharbor.example", password ?? "");
    for (const [level, rate] of [
      [1, 20],
      [2, 5],
      [3, 2],
    ] as const) {
      const operator = level === 1 ? page : partner;
      if (level > 1) await partner.getByText("直属下级", { exact: true }).first().click();
      await operator
        .getByRole("button", { name: level === 1 ? "新增代理账号" : "创建下级代理" })
        .click();
      const dialog = operator.locator("dialog[open]");
      await dialog.locator('[name="name"]').fill(code(level));
      await dialog.locator('[name="email"]').fill(email(level));
      await dialog.locator('[name="password"]').fill(secret);
      await dialog.locator('[name="code"]').fill(code(level));
      const input = dialog.locator('input[name="direct"]');
      if (level > 1) {
        const max = level === 2 ? 20 : 5;
        await expect(input).toHaveAttribute("max", String(max));
        await input.fill(String(max + 0.01));
        await dialog.getByRole("button", { name: "创建代理", exact: true }).click();
        await expect(dialog.locator('input[name="direct"]:invalid')).toBeVisible();
      }
      await input.fill(String(rate));
      await dialog.getByRole("button", { name: "创建代理", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(operator.getByText(code(level), { exact: true }).first()).toBeVisible();
      if (level > 1) await partner.getByRole("button", { name: "退出登录" }).click();
      await login(partner, "/partner", email(level), secret);
      await expect(partner.getByRole("heading", { name: code(level) })).toBeVisible();
      await expect(partner.getByRole("main")).toContainText(
        `第 ${level} 级代理 · 分佣额度 ${rate}%`,
      );
    }
    await partner.getByText("佣金明细", { exact: true }).first().click();
    await expect(partner.getByRole("main")).toContainText("已结算佣金");
    expect(partnerPageErrors).toEqual([]);
  } finally {
    await partner.close();
  }
});
