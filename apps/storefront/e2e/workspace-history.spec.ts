import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Locator } from "@playwright/test";
import { addPartner, adminOrigin, button, choose, dialog, login, register, test } from "./journey";
import { requireLocalStack } from "./manual-gateway";

test.use({ actionTimeout: 12000 });

const container = process.env.E2E_FIXTURE_DATABASE;

// Accept only the PostgreSQL container ID from the disposable Compose project.
// Actor identifiers are passed as quoted psql variables, never interpolated into SQL.
function insertHistory(code: string, email: string) {
  if (!container || !/^[0-9a-f]{64}$/.test(container)) throw Error("No test container");
  const project = execFileSync(
    "docker",
    [
      "inspect",
      "--format",
      '{{index .Config.Labels "com.docker.compose.project"}}:{{index .Config.Labels "com.docker.compose.service"}}',
      container,
    ],
    { encoding: "utf8" },
  ).trim();
  if (!/^cwcoverage\d+:postgres$/.test(project)) throw Error("Expected a disposable test stack");
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      container,
      "psql",
      "-Xq",
      "-U",
      "king_cigar",
      "-d",
      "king_cigar",
      "-v",
      "ON_ERROR_STOP=1",
      "-v",
      `code=${code}`,
      "-v",
      `email=${email}`,
    ],
    { input: readFileSync("e2e/history.fixture.sql") },
  );
}

async function jump(pager: Locator, last?: number) {
  const field = pager.getByRole("spinbutton");
  await expect(field).toBeEnabled();
  const max = last ?? Number(await field.getAttribute("max"));
  expect(max).toBeGreaterThan(1);
  await field.fill("0");
  await field.press("Enter");
  await expect(field).toHaveValue("1");
  await field.fill(String(max));
  await field.press("Enter");
  await expect(field).toHaveValue(String(max));
  await expect(button(pager, "下一页")).toBeDisabled();
  await expect(button(pager, "上一页")).toBeEnabled();
}

test("look up long histories across the customer, order, return and partner workspaces", async ({
  page,
  browser,
}) => {
  test.skip(!container, "Requires the disposable database created by the coverage runner");
  test.setTimeout(155000);
  requireLocalStack();
  const buyer = await browser.newPage();
  const partner = await browser.newPage();
  try {
    const identity = await register(buyer);
    await login(page, "/agents");
    const account = await addPartner(page);
    const { code } = account;
    insertHistory(code, identity.email);
    const main = page.locator("main");
    const dlg = dialog(page);
    const pager = (name: string) => page.getByRole("navigation", { name, exact: true });
    await page.goto(`${adminOrigin}/orders`);
    const search = main.getByLabel("搜索订单", { exact: true });
    await search.fill(`${code}-`);
    await expect(pager("订单分页")).toContainText("/ 223");
    await button(pager("订单分页"), "下一页").click();
    await expect(pager("订单底部分页")).toContainText("51–100");
    await button(pager("订单底部分页"), "上一页").click();
    await expect(pager("订单分页").getByRole("spinbutton")).toHaveValue("1");
    await jump(pager("订单分页"), 5);
    await expect(main).toContainText(`${code}-001`);
    await button(
      main
        .getByRole("row")
        .filter({ hasText: `${code}-000` })
        .first(),
      "处理",
    ).click();
    await choose(page, dlg.getByRole("combobox", { name: "订单状态" }), "已付款");
    await dlg.locator('input[type="datetime-local"]').fill("2020-10-01T12:05:10");
    await button(dlg, "保存订单").click();
    await expect(dlg.getByRole("alert")).toContainText("到账时间");
    await button(dlg, "取消").click();
    await main.getByLabel("搜索售后").fill(identity.email);
    await expect(pager("售后分页")).toContainText("/ 101");
    const statusFilter = main.getByRole("combobox", { name: "售后筛选" });
    await choose(page, statusFilter, /待跟进/);
    await expect(statusFilter).toContainText("待跟进");
    await choose(page, statusFilter, "全部售后");
    await expect(pager("售后分页")).toContainText("/ 101");
    await jump(pager("售后分页"), 3);
    await expect(main).toContainText(`RMA-${code}-001`);
    await page.goto(`${adminOrigin}/customers`);
    await main.getByLabel("搜索客户").fill(`${code} City`);
    const result = main.getByRole("row").filter({ hasText: identity.email }).first();
    await expect(result).toContainText("201");
    await button(result, "档案").click();
    await jump(pager("历史订单分页"));
    await expect(dlg).toContainText(`${code}-001`);
    await choose(page, dlg.getByRole("combobox", { name: "绑定代理" }), new RegExp(code));
    await button(dlg, "关闭弹窗").click();
    await page.goto(`${adminOrigin}/agents`);
    await button(account.row, "利润报表").click();
    await choose(page, dlg.getByRole("combobox", { name: "按订单状态筛选" }), "已付款");
    await expect(pager("代理订单分页")).toContainText("/ 201");
    await jump(pager("代理订单分页"));
    await expect(dlg).toContainText(`${code}-001`);
    await button(dlg, "关闭弹窗").click();
    await jump(pager("佣金分页"));
    await button(pager("退单佣金分页"), "下一页").click();
    await expect(pager("退单佣金分页")).toContainText("21–");
    await button(pager("退单佣金分页"), "上一页").click();
    const review = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "退单佣金核对" }) })
      .last();
    await button(review, "刷新").click();
    await button(
      review.getByText(`${code}-222`, { exact: true }).locator("../.."),
      "核对处理",
    ).click();
    await expect(dlg).toContainText("核对记录 #21");
    await button(dlg, "下一页").click();
    await expect(dlg).not.toContainText("核对记录 #21");
    await button(dlg, "上一页").click();
    await expect(dlg).toContainText("核对记录 #21");
    await button(dlg, "关闭弹窗").click();
    await login(partner, "/partner", account.email, account.password);
    await partner.getByText("客户订单", { exact: true }).first().click();
    await jump(partner.getByRole("navigation", { name: "订单分页" }));
    await partner.getByText("佣金明细", { exact: true }).first().click();
    await jump(partner.getByRole("navigation", { name: "佣金分页" }));
    await buyer.reload();
    const history = buyer.locator("main");
    await expect(history).toContainText("共 201 笔订单");
    await expect(history).toContainText("HK$201,000.00");
    await button(history, /关联售后单.*101/).click();
    await expect(history).toContainText(`${code}-101`);
    await button(history, "下一页").click();
    await expect(history).toContainText(`${code}-089`);
    await button(history, "上一页").click();
    await expect(history).toContainText(`${code}-101`);
    await button(history, "全部订单").click();
    await expect(history).toContainText(`${code}-201`);
  } finally {
    await buyer.close();
    await partner.close();
  }
});
