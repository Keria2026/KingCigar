import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { type Browser, expect, type Page, type TestInfo, test } from "@playwright/test";
import { fetchVerificationCodeFromMailpit, slideToConfirm } from "./checkout-helpers";
import { runWithManualPayment, verifyPaymentLinks } from "./manual-gateway";

const adminUrl = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
const shopUrl = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";

test.use({ actionTimeout: 20_000 });

test("publish a SKU, buy two units, approve the full refund and restock exactly once", async ({
  page: admin,
  browser,
}, testInfo) => {
  test.setTimeout(180_000);
  await runRefund(admin, browser, testInfo, process.env.E2E_MANUAL_IM === "1");
});

if (process.env.E2E_EXERCISE_MANUAL === "1") {
  test("switch to manual payment, confirm a USD sale in the back office, refund and restore the demo gateway", async ({
    page,
    browser,
  }, info) => {
    test.setTimeout(245_000);
    const control = await page.context().newPage();
    try {
      await runWithManualPayment(control, () => runRefund(page, browser, info, true));
    } finally {
      await control.close();
    }
  });
}

async function runRefund(
  admin: Page,
  browser: Browser,
  testInfo: TestInfo,
  manualPayment: boolean,
) {
  const password = process.env.PRIMARY_ADMIN_PASSWORD;
  test.skip(!password, "Requires the test administrator");
  const id = randomUUID().slice(0, 8).toUpperCase();
  const sku = `CW-QA-${id}`;
  const title = `联调雪茄双支装 ${id}`;
  const email = `trade-${id.toLowerCase()}@example.test`;
  const searchUrl = `${shopUrl}/zh/shop?q=${sku}`;
  const customer = await browser.newContext(
    process.env.E2E_MOBILE_BUYER === "1"
      ? {
          viewport: { width: 375, height: 667 },
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 2,
        }
      : { viewport: { width: 1440, height: 900 } },
  );
  const buyer = await customer.newPage();
  const errors: string[] = [];
  for (const page of [admin, buyer]) {
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.url().includes("/v1/") && response.status() >= 500) {
        errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
      }
    });
  }
  const row = admin.getByRole("row").filter({ has: admin.getByText(sku, { exact: true }) });
  const editor = admin.getByRole("dialog");
  let orderNumber = "";
  let returnNumber = "";
  let total = "";
  let duplicateStatus: number | undefined;
  try {
    await test.step("Save an inactive SKU and publish it through brand management", async () => {
      await admin.goto(`${adminUrl}/brands`);
      await admin.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
      await admin.locator('input[name="password"]').fill(password ?? "");
      await admin.getByRole("button", { name: "安全登录" }).click();
      await admin
        .getByRole("row")
        .filter({ has: admin.getByText("Davidoff", { exact: true }) })
        .getByRole("link", { name: "查看 SKU" })
        .click();
      await admin.getByRole("button", { name: "新增 SKU" }).click();
      await editor.getByLabel("SKU 展示名称").fill(title);
      await editor.getByLabel(/SKU 编码/).fill(sku);
      await editor.getByLabel(/销售价/).fill("198.00");
      await editor.getByLabel(/采购成本/).fill("90.00");
      await expect(editor).toContainText("US$25.43");
      await editor.getByText("美元 USD", { exact: true }).click();
      await expect(editor.getByLabel(/销售价/)).toHaveValue("25.43");
      await expect(editor).toContainText("HK$198.00");
      await editor.getByLabel("单件含支数").fill("2");
      await editor.getByLabel("中文包装名称", { exact: false }).fill("双支盒装");
      await editor.getByLabel("英文包装名称", { exact: false }).fill("Box of 2");
      await editor.getByLabel("可售库存").fill("8");
      const active = editor.getByRole("switch", { name: "上架销售" });
      await expect(active).toBeChecked();
      await active.click();
      await editor.getByRole("button", { name: "保存 SKU 规格" }).click();
      await expect(editor).toBeHidden();
      await admin.getByRole("searchbox", { name: "搜索 SKU" }).fill(sku);
      await expect(row).toContainText("已下架");
      await buyer.goto(searchUrl);
      await expect(buyer.getByText("未找到符合当前筛选条件的雪茄")).toBeVisible();
      await row.getByRole("button", { name: "编辑规格" }).click();
      await active.click();
      await editor.getByRole("button", { name: "保存 SKU 规格" }).click();
      await expect(editor).toBeHidden();
      await expect(row).toContainText("上架中");
      await expect(row.getByRole("cell", { name: "8", exact: true })).toBeVisible();
      await admin.locator("main").screenshot({ path: testInfo.outputPath("01-listed.png") });
      await buyer.reload();
      await expect(buyer.locator("article h3 a", { hasText: title })).toBeVisible();
    });

    await test.step("Register a buyer, find the new SKU and submit a two-unit order", async () => {
      await buyer.goto(`${shopUrl}/zh/account?mode=register`);
      await buyer.locator('input[name="name"]').fill("联调买家");
      await buyer.locator('input[name="email"]').fill(email);
      await buyer.getByRole("button", { name: "发送验证码" }).click();
      await expect(buyer.locator("#account-verification-help")).toContainText("验证码已发送");
      await buyer
        .locator('input[name="verification_code"]')
        .fill(await fetchVerificationCodeFromMailpit(email));
      await buyer.locator("#account-password").fill(randomUUID());
      await buyer.getByRole("button", { name: "创建账户" }).click();
      await expect(buyer.getByRole("heading", { name: "我的账户" })).toBeVisible();
      await buyer.goto(searchUrl);
      await buyer.locator("article h3 a", { hasText: title }).click();
      await expect(buyer.getByRole("heading", { level: 1 })).toContainText(title);
      await buyer.getByRole("button", { name: "增加数量" }).click();
      await buyer
        .getByRole("button", { name: /加入购物袋|加入雪茄盒/ })
        .first()
        .click();
      await buyer
        .getByRole("banner")
        .getByRole("button", { name: /购物袋|雪茄盒/ })
        .first()
        .click();
      const bag = buyer.locator('dialog[data-placement="end"][open]');
      await expect(bag).toContainText(title);
      await bag.locator('a[href$="/checkout"]').click();
      const quote = buyer.locator("main aside");
      await expect(quote).toContainText(title);
      await expect(quote.getByText("商品原价小计", { exact: true }).locator("..")).toContainText(
        "396.00",
      );
      const quotedTotal = quote.getByText("应付合计", { exact: true }).locator("..").locator("dd");
      await expect(quotedTotal).toContainText("HK$642.18");
      await buyer.getByPlaceholder("收件人真实姓名").fill("联调买家");
      await buyer.getByPlaceholder("+86 138 0000 0000").fill("+86 13900000000");
      await buyer.getByPlaceholder(/上海市/).fill("浙江省");
      await buyer.getByPlaceholder(/静安区/).fill("杭州市");
      await buyer.getByPlaceholder(/200040/).fill("310000");
      await buyer.getByPlaceholder(/街道/).fill("测试路 8 号");
      await buyer.getByRole("combobox", { name: "计价币种" }).click();
      await buyer.getByRole("option", { name: /USD/ }).click();
      await expect(quote).toContainText("US$50.86");
      await expect(quotedTotal).toContainText("US$82.47");
      await expect(buyer.getByPlaceholder("收件人真实姓名")).toHaveValue("联调买家");
      total = ((await quotedTotal.textContent()) ?? "").trim();
      await quote.screenshot({ path: testInfo.outputPath("02-checkout.png") });
      await buyer.locator('main button[type="submit"]').click();
      const summary = buyer.locator("main dl");
      await expect(summary).toContainText("待付款");
      await expect(buyer.locator("main h1")).toBeFocused();
      await expect(buyer.locator("main")).toContainText("请在 30 分钟内完成支付");
      await expect(
        buyer.locator("[data-glass-toast]").filter({ hasText: "订单已创建" }),
      ).toHaveCount(0);
      await expect(summary).toContainText(total);
      orderNumber = ((await summary.locator("dd.font-mono").textContent()) ?? "").trim();
      expect(orderNumber).toMatch(/^KC-/);
      await admin.reload();
      await expect(row.getByRole("cell", { name: "6", exact: true })).toBeVisible();
    });

    await test.step("Confirm payment and request a full refund as the buyer", async () => {
      if (manualPayment) {
        const contact = buyer.getByRole("link", { name: /Telegram 联系客服/ });
        await expect(contact).toBeVisible();
        expect(decodeURIComponent((await contact.getAttribute("href")) ?? "")).toContain(
          orderNumber,
        );
        await expect(buyer.getByRole("slider")).toHaveCount(0);
        if (process.env.E2E_EXERCISE_MANUAL === "1") await verifyPaymentLinks(buyer, orderNumber);
        await admin.locator('#admin-nav a[href="/orders"]').click();
        await admin
          .locator('button[aria-haspopup="dialog"]')
          .filter({ hasText: orderNumber })
          .click();
        await editor.getByRole("combobox", { name: "订单状态" }).click();
        await admin.getByRole("option", { name: "已付款", exact: true }).click();
        await editor.getByRole("button", { name: "保存订单" }).click();
        await expect(editor).toBeHidden();
      } else {
        const slider = buyer.getByRole("slider");
        await slider.scrollIntoViewIfNeeded();
        const [confirmed] = await Promise.all([
          buyer.waitForResponse(
            (response) =>
              response.url().endsWith(`/orders/${orderNumber}/demo-confirm`) &&
              response.request().method() === "POST",
          ),
          slideToConfirm(buyer, slider),
        ]);
        expect(confirmed.ok()).toBe(true);
        await expect(buyer.locator("main dl")).toContainText("已付款");
        await expect(buyer.locator("main")).not.toContainText("请在 30 分钟内完成支付");
        await expect(slider).toHaveCount(0);
      }
      await buyer.goto(`${shopUrl}/zh/account`);
      const order = buyer.locator("article", { hasText: orderNumber });
      await expect(order).toContainText("已付款");
      await order.screenshot({ path: testInfo.outputPath("03-paid.png") });
      await expect(order).toContainText(total);
      await order.getByRole("button", { name: "申请退换货售后" }).click();
      await expect(order.getByRole("combobox", { name: "售后类型" })).toContainText("退款");
      await order.getByPlaceholder(/外盒/).fill("全单退款联调，两件商品已交回验收。");
      await order.getByRole("button", { name: "提交售后申请" }).click();
      await expect(order).toContainText("待审核");
      returnNumber = ((await order.getByText(/^RMA-/).textContent()) ?? "").trim();
      expect(returnNumber).toMatch(/^RMA-/);
    });

    await test.step("Approve and complete the identified refund with stock restoration", async () => {
      await admin.locator('#admin-nav a[href="/orders"]').click();
      if (manualPayment) await admin.reload();
      const ticket = admin.getByRole("row").filter({ hasText: returnNumber });
      const orderRow = admin.getByRole("row").filter({
        has: admin.locator('button[aria-haspopup="dialog"]').filter({ hasText: orderNumber }),
      });
      await expect(orderRow).toContainText("已付款");
      await expect(ticket).toContainText(orderNumber);
      await expect(ticket).toContainText(total);
      await expect(ticket).toContainText("HK$642.24");
      await ticket.getByRole("button", { name: orderNumber, exact: true }).click();
      await expect(editor).toContainText(orderNumber);
      await editor.getByRole("button", { name: "取消", exact: true }).click();
      await expect(editor).toHaveCount(0);
      const processReturn = ticket.getByRole("button", { name: "处理售后" });
      await processReturn.click();
      const status = editor.getByRole("combobox", { name: "售后状态" });
      await status.click();
      await admin.getByRole("option", { name: "批准", exact: true }).click();
      await editor.getByRole("button", { name: "保存售后状态" }).click();
      await expect(ticket).toContainText("已批准");
      await processReturn.click();
      await status.click();
      await admin.getByRole("option", { name: "登记已退款", exact: true }).click();
      const restock = editor.getByRole("checkbox", { name: /自动补回库存/ });
      if (!(await restock.isChecked())) {
        await editor.getByText("收货验真后自动补回库存", { exact: true }).click();
      }
      await expect(restock).toBeChecked();
      const completion = admin.waitForRequest(
        (r) => r.url().includes("/v1/admin/returns/") && r.method() === "PATCH",
      );
      await editor.getByRole("button", { name: "保存售后状态" }).click();
      await expect(ticket).toContainText("已完成");
      await expect(orderRow).toContainText("已退款");
      await ticket.screenshot({ path: testInfo.outputPath("04-refund.png") });
      await expect(processReturn).toHaveCount(0);
      const original = await completion;
      const response = await admin.request.patch(original.url(), {
        headers: {
          authorization: (await original.headerValue("authorization")) ?? "",
          "content-type": "application/json",
        },
        data: original.postData() ?? "",
      });
      duplicateStatus = response.status();
      expect(duplicateStatus).toBe(409);
      await buyer.reload();
      const order = buyer.locator("article", { hasText: orderNumber });
      await expect(order).toContainText("已退款");
      await expect(order).toContainText(returnNumber);
      await expect(order).toContainText("已完成");
      await expect(order).toContainText(total);
      await order.screenshot({ path: testInfo.outputPath("05-buyer-refund.png") });
      await admin.locator('#admin-nav a[href="/catalog"]').click();
      await admin.getByRole("searchbox", { name: "搜索 SKU" }).fill(sku);
      await expect(row.getByRole("cell", { name: "8", exact: true })).toBeVisible();
      await admin.locator("main").screenshot({ path: testInfo.outputPath("06-restocked.png") });
    });
    expect(errors).toEqual([]);
    const transactionPath = testInfo.outputPath("transaction.json");
    await writeFile(
      transactionPath,
      JSON.stringify({
        sku,
        title,
        orderNumber,
        returnNumber,
        total,
        duplicateStatus,
        manualPayment,
      }),
    );
    await testInfo.attach("transaction", {
      path: transactionPath,
      contentType: "application/json",
    });
  } finally {
    await customer.close();
  }
}
