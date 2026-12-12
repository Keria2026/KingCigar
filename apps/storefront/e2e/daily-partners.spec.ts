import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import { createApiClient } from "@repo/api-client";
import { slideToConfirm } from "./checkout-helpers";
import { adminOrigin, adminPassword, button, choose, dialog, login, test } from "./journey";
import { requireLocalStack } from "./manual-gateway";
import { apiURL, checkoutFixture } from "./order-fixture";

test.use({ actionTimeout: 12000 });
test.skip(!adminPassword, "Requires an isolated administrator");

async function addPartner(page: Page, parent?: string) {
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

test("allocate a child budget across two workspaces and remove an inactive agent without sales", async ({
  page,
  browser,
}) => {
  test.setTimeout(110000);
  requireLocalStack();
  await login(page, "/agents");
  const parent = await addPartner(page);
  const child = await addPartner(page, parent.code);
  const workspace = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await workspace
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin: adminOrigin });
    await login(workspace, "/partner", parent.email, parent.password);
    await button(workspace, /使用说明$/).click();
    await button(dialog(workspace), "知道了").click();
    await button(workspace, "复制推广链接").click();
    await expect(button(workspace, "已复制")).toBeVisible();
    expect(await workspace.evaluate(() => navigator.clipboard.readText())).toContain(parent.code);
    await workspace.getByText("直属下级", { exact: true }).first().click();
    const row = workspace.getByRole("row").filter({ hasText: child.code });
    await button(row, /调整/).click();
    const amount = dialog(workspace).locator("input[name=rate]");
    await expect(amount).toHaveAttribute("max", "20");
    await amount.fill("5.25");
    await button(dialog(workspace), "保存比例").click();
    await expect(row).toContainText("5.25%");
    await workspace.getByText("客户订单", { exact: true }).first().click();
    await workspace.getByRole("link", { name: "管理员入口" }).click();
    await expect(workspace).toHaveURL(`${adminOrigin}/`);
    await expect(button(workspace, "安全登录")).toBeVisible();
  } finally {
    await workspace.close();
  }
  await page.reload();
  await expect(child.row).toContainText("5.25%");
  const form = dialog(page);
  await button(child.row, "编辑").click();
  await form.locator("[name=name]").fill(`${child.code}修改`);
  await choose(page, form.getByRole("combobox", { name: "状态" }), "暂停");
  await button(form, "保存").click();
  await expect(child.row).toContainText(`${child.code}修改`);
  await button(child.row, "删除").click();
  await button(form, "确认删除代理").click();
  await expect(child.row).toHaveCount(0);
});

async function checkPages(scope: Locator) {
  const next = button(scope, "下一页");
  const previous = button(scope, "上一页");
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(next).toBeEnabled();
  await expect(previous).toBeDisabled();
}

test("profit report, individual and partial payments, double submission and shared receipt history", async ({
  page,
  browser,
}) => {
  test.setTimeout(155000);
  requireLocalStack();
  await login(page, "/agents");
  const account = await addPartner(page);
  const token = await page.evaluate(() => sessionStorage.getItem("kc.admin.session"));
  const client = createApiClient(apiURL, { headers: { Authorization: `Bearer ${token}` } });
  const result = await client.GET("/v1/admin/agents");
  const agent = result.data?.agents.find((r) => r.agent_code === account.code);
  if (!agent) throw Error("Missing local partner");
  const paid = async (currency: "USD" | "HKD") =>
    checkoutFixture({ paid: true, currency, referralCode: account.code });
  const fromReport = await paid("USD");
  const fromLedger = await paid("HKD");
  const partial = await paid("USD");
  await page.reload();
  const reportRoute = `**/v1/admin/agents/${agent.id}/report*`;
  await page.route(reportRoute, (r) => r.fulfill({ status: 408, json: { detail: "timeout" } }));
  const dlg = dialog(page);
  await button(account.row, "利润报表").click();
  await expect(button(dlg, "重试")).toBeVisible({ timeout: 20000 });
  await page.unroute(reportRoute);
  await button(dlg, "重试").click();
  const status = dlg.getByRole("combobox", { name: "按订单状态筛选" });
  await choose(page, status, "已取消");
  await expect(dlg).not.toContainText(fromReport.number);
  await choose(page, status, "已付款");
  const orderRow = (root: Locator, number: string) =>
    root.getByRole("row").filter({ hasText: number }).first();
  const reportRow = orderRow(dlg, fromReport.number);
  await button(reportRow, "确认结算").click();
  await expect(button(reportRow, "确认结算")).toHaveCount(0);
  await button(dlg, "关闭弹窗").click();
  const ledger = page.locator("main");
  const ledgerRow = orderRow(ledger, fromLedger.number);
  const settle = async () => {
    await button(ledgerRow, "登记付款").click();
    const slider = dlg.getByRole("slider");
    await slider.scrollIntoViewIfNeeded();
    await slideToConfirm(page, slider);
  };
  await page.route(
    "**/v1/admin/commissions/*/settle",
    (route) => route.fulfill({ status: 409, json: { detail: "测试重复登记" } }),
    { times: 1 },
  );
  await settle();
  await expect(page.getByText("测试重复登记", { exact: true }).first()).toBeVisible();
  await button(dlg, "关闭弹窗").click();
  await settle();
  await expect(dlg).toBeHidden();
  await expect(button(ledgerRow, "登记付款")).toHaveCount(0);
  const path = { id: agent.id };
  const statement = async () => {
    const s = await client.GET("/v1/admin/agents/{id}/settlements", { params: { path } });
    if (!s.data) throw Error("Could not load balances");
    return s.data;
  };
  const initial = await statement();
  expect(initial.outstanding).toBeGreaterThan(25);
  // Insert a full page of one-cent receipts through the typed API. Replay the
  // first key to check that a lost response cannot debit an account twice.
  for (let seq = 0; seq < 21; seq++) {
    const body = {
      request_key: randomUUID(),
      start_day: initial.start_day,
      end_day: initial.end_day,
      paid_day: initial.end_day,
      expected_balance: initial.period_balance - seq,
      amount_minor: 1,
    };
    const pay = () => client.POST("/v1/admin/agents/{id}/settlements", { params: { path }, body });
    const saved = await pay();
    expect(saved.response.ok).toBe(true);
    if (seq === 0) expect((await pay()).data).toEqual(saved.data);
  }
  expect((await statement()).outstanding).toBe(initial.outstanding - 21);
  await page.reload();
  await button(orderRow(ledger, partial.number), "结算余款").click();
  for (const name of ["本周", "本月", "全部未清"]) {
    await button(dlg, name).click();
  }
  await button(dlg, /起始日/).click();
  await button(page.getByRole("dialog", { name: /起始日/ }), "今天").click();
  await checkPages(dlg);
  await button(dlg, "填入全部余额").click();
  await button(dlg, "核对付款").click();
  await button(dlg, "确认已付款").click();
  await expect(dlg).toContainText("付款已登记");
  expect((await statement()).outstanding).toBe(0);
  await button(dlg, "关闭弹窗").click();
  const partner = await browser.newPage();
  try {
    await login(partner, "/partner", account.email, account.password);
    await partner.getByText("佣金明细", { exact: true }).first().click();
    await expect(partner.getByText("我的结算记录")).toBeVisible();
    await checkPages(partner.locator("main"));
    await expect(partner.locator("main")).toContainText(partial.number);
  } finally {
    await partner.close();
  }
});

test("a paid refund needs explicit partial offset or expense and preserves its original payment", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  requireLocalStack();
  await login(page, "/agents");
  const account = await addPartner(page);
  const token = await page.evaluate(() => sessionStorage.getItem("kc.admin.session"));
  const client = createApiClient(apiURL, { headers: { Authorization: `Bearer ${token}` } });
  const result = await client.GET("/v1/admin/agents");
  const agent = result.data?.agents.find((r) => r.agent_code === account.code);
  if (!agent) throw Error("Missing local partner");
  const order = () =>
    checkoutFixture({
      paid: true,
      referralCode: account.code,
      slug: "romeo-y-julieta-mille-fleurs",
    });
  const first = await order();
  const path = { id: agent.id };
  const statement = async () => {
    const res = await client.GET("/v1/admin/agents/{id}/settlements", { params: { path } });
    if (!res.data) throw Error("Could not load statement");
    return res.data;
  };
  const initial = await statement();
  const total = initial.outstanding;
  expect(total).toBeGreaterThan(123);
  const paid = await client.POST("/v1/admin/agents/{id}/settlements", {
    params: { path },
    body: {
      request_key: randomUUID(),
      start_day: initial.start_day,
      end_day: initial.end_day,
      paid_day: initial.end_day,
      expected_balance: initial.period_balance,
      amount_minor: total,
    },
  });
  expect(paid.response.ok).toBe(true);
  const receipt = (await statement()).history[0];
  await order();
  expect((await statement()).outstanding).toBe(total);
  const refund = await client.PATCH("/v1/admin/orders/{order_number}", {
    params: { path: { order_number: first.number } },
    body: {
      status: "refunded",
      note: "隔离环境全额退款核对",
      tracking_number: "",
      tracking_carrier: "",
    },
  });
  expect(refund.response.ok).toBe(true);
  const reviews = async () => {
    const res = await client.GET("/v1/admin/commission-reviews", {
      params: { query: { agent_id: agent.id, include_closed: true } },
    });
    if (!res.data) throw Error("Missing refund review");
    return res.data;
  };
  expect((await reviews()).summary).toMatchObject({
    open_count: 1,
    pending: total,
    absorbed: 0,
    offset_amount: 0,
  });
  expect((await statement()).outstanding).toBe(total);
  await page.reload();
  const section = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "退单佣金核对" }) })
    .last();
  const row = section.getByText(first.number, { exact: true }).locator("../..");
  const dlg = dialog(page);
  await button(row, "核对处理").click();
  await button(dlg, "抵扣可结佣金").click();
  await dlg.getByLabel("核对依据").fill("核对原凭证后抵扣");
  const input = dlg.getByLabel("处理金额（港币）");
  for (const invalid of ["0", "-1", "1.234", "99999999"]) {
    await input.fill(invalid);
    await expect(button(dlg, "核对金额")).toBeDisabled();
  }
  await input.fill("1.23");
  await button(dlg, "核对金额").click();
  await expect(dlg).toContainText("处理后可结");
  await expect(dlg).toContainText("处理后待核对");
  await button(dlg, "确认抵扣可结佣金").click();
  await expect(dlg).toBeHidden();
  expect((await statement()).outstanding).toBe(total - 123);
  expect((await reviews()).summary).toMatchObject({
    open_count: 1,
    pending: total - 123,
    absorbed: 0,
    offset_amount: 123,
  });
  await button(row, "核对处理").click();
  await button(dlg, "平台承担").click();
  await expect(button(dlg, "核对金额")).toBeDisabled();
  await dlg.getByLabel("核对依据").fill("平台承担余款");
  await button(dlg, "核对金额").click();
  await button(dlg, "确认平台承担").click();
  await expect(dlg).toBeHidden();
  await expect(row).toHaveCount(0);
  await button(section, "含已处理记录").click();
  await button(row, "查看记录").click();
  await expect(dlg).toContainText("核对原凭证后抵扣");
  await expect(dlg).toContainText("平台承担余款");
  const final = await statement();
  expect(final.outstanding).toBe(total - 123);
  expect(final.history).toHaveLength(2);
  expect(final.history[1]).toEqual(receipt);
  expect(final.history[0]).toMatchObject({ offset_order: first.number, amount_minor: 123 });
  expect((await reviews()).summary).toMatchObject({
    open_count: 0,
    pending: 0,
    absorbed: total - 123,
    offset_amount: 123,
  });
  const partner = await browser.newPage();
  try {
    await login(partner, "/partner", account.email, account.password);
    await partner.getByText("佣金明细", { exact: true }).first().click();
    await expect(partner.locator("main")).toContainText(`非现金抵扣 · ${first.number}`);
  } finally {
    await partner.close();
  }
});
