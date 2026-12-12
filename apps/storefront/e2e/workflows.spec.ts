import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { createApiClient } from "@repo/api-client";

test.use({ actionTimeout: 10000 });
const admin = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
const shop = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
const api = createApiClient(process.env.E2E_API_URL ?? "http://localhost:18082");
const password = process.env.PRIMARY_ADMIN_PASSWORD;

async function openAdmin(page: Page, path: string) {
  test.skip(!password, "Requires the test administrator");
  await page.goto(admin + path);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator("input[name=password]").fill(password ?? "");
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page.locator("#admin-nav")).toBeVisible();
  return page.locator("dialog[open]");
}

test("create a least-privilege role, assign staff, disable and remove both", async ({ page }) => {
  test.setTimeout(100000);
  const dlg = await openAdmin(page, "/roles");
  const id = randomUUID().slice(0, 8);
  const role = `权限核对${id}`;
  const email = `clerk-${id}@example.test`;
  await page.getByRole("button", { name: "创建角色", exact: true }).click();
  await dlg.getByLabel(/角色标识/).fill(`role_${id}`);
  await dlg.getByLabel("角色名称").fill(role);
  await dlg.getByLabel("职责说明").fill("仅查看订单和店铺");
  await dlg.getByText("全部勾选").click();
  await dlg.getByText("清空").click();
  await dlg.getByText("创建角色", { exact: true }).click();
  await expect(dlg).toContainText("请至少勾选");
  await dlg.getByText("查看订单与售后", { exact: true }).click();
  await dlg.getByText("查看店铺与渠道", { exact: true }).click();
  await dlg.getByText("创建角色", { exact: true }).click();
  await expect(dlg).toHaveCount(0);
  const row = page.getByRole("row").filter({ hasText: role });
  await row.getByText("编辑权限").click();
  await dlg.getByLabel("关闭弹窗").click();
  await expect(dlg).toBeHidden();
  await row.getByText("编辑权限").click();
  await dlg.getByText("全选本组").first().click();
  await dlg.getByText("取消本组").first().click();
  await dlg.getByRole("button", { name: "保存权限", exact: true }).click();
  await expect(dlg).toHaveCount(0);
  await page.getByText(/^管理员账号 \(/).click();
  await page.getByRole("button", { name: "新增管理员账号", exact: true }).click();
  await dlg.getByLabel("登录邮箱").fill(email);
  await dlg.getByLabel("显示名称").fill(`查单员${id}`);
  await dlg.getByRole("combobox", { name: "分配角色" }).click();
  await page.getByRole("option", { name: role }).click();
  const staffPassword = randomUUID();
  await dlg.getByLabel(/初始登录密码/).fill(staffPassword);
  await dlg.getByRole("button", { name: "创建账号", exact: true }).click();
  const staff = page.getByRole("row").filter({ hasText: email });
  await expect(staff).toBeVisible();
  const restricted = await page.context().newPage();
  try {
    await restricted.goto(`${admin}/payments`);
    await restricted.getByLabel("邮箱地址").fill(email);
    await restricted.locator('input[name="password"]').fill(staffPassword);
    await restricted.getByRole("button", { name: "安全登录" }).click();
    await expect(restricted.locator('#admin-nav a[href="/payments"]')).toHaveCount(0);
    await restricted.getByRole("link", { name: "返回可用工作台" }).click();
    await expect(restricted).toHaveURL(/\/orders$/);
    await restricted.locator('#admin-nav a[href="/storefront"]').click();
    await expect(restricted.getByText("真实商城预览已连接", { exact: true })).toBeVisible();
    await expect(restricted.getByRole("button", { name: "保存草稿" })).toBeDisabled();
    const viewer = restricted.frameLocator("iframe[title='商城草稿实时预览']");
    await expect(viewer.locator("[data-inline-field]")).toHaveCount(0);
    const contentLink = viewer.locator("main [data-preview-region] a[href]").first();
    await contentLink.press("Enter");
    await viewer.locator('footer a[href*="/pages/"]').first().click();
    await expect(viewer.locator('[data-preview-region="header"]')).toBeAttached();
    await expect(restricted.getByRole("button", { name: "发布上线" })).toBeDisabled();
  } finally {
    await restricted.close();
  }
  await staff.getByText("编辑账号").click();
  await dlg.getByLabel("关闭弹窗").click();
  await expect(dlg).toBeHidden();
  await staff.getByText("编辑账号").click();
  await dlg.getByRole("button", { name: "取消", exact: true }).click();
  await staff.getByText("编辑账号").click();
  await dlg.getByText("启用此管理员账号").click();
  await dlg.getByRole("button", { name: "保存变更", exact: true }).click();
  await expect(staff).toContainText("已停用");
  await staff.getByText("删除").click();
  await dlg.getByRole("button", { name: "关闭弹窗" }).click();
  await staff.getByText("删除").click();
  await dlg.getByRole("button", { name: "取消", exact: true }).click();
  await staff.getByText("删除").click();
  await dlg.getByRole("button", { name: "确认删除", exact: true }).click();
  await expect(staff).toHaveCount(0);
  await page.getByText(/^角色与权限范围 \(/).click();
  await row.getByText("删除").click();
  await dlg.getByRole("button", { name: "关闭弹窗" }).click();
  await row.getByText("删除").click();
  await dlg.getByRole("button", { name: "取消", exact: true }).click();
  await row.getByText("删除").click();
  await dlg.getByRole("button", { name: "确认删除", exact: true }).click();
  await expect(row).toHaveCount(0);
});

test("inspect a payment channel, configure and remove an inactive test gateway", async ({
  page,
}) => {
  const dlg = await openAdmin(page, "/payments");
  const id = randomUUID().slice(0, 8);
  const label = `测试收款${id}`;
  await page.getByRole("button", { name: "检测连接", exact: true }).first().click();
  await expect(dlg).toBeVisible();
  await dlg.getByLabel("关闭弹窗").click();
  await page.getByRole("button", { name: "新建支付渠道" }).click();
  await dlg.getByLabel("关闭弹窗").click();
  await expect(dlg).toBeHidden();
  await page.getByRole("button", { name: "新建支付渠道" }).click();
  await dlg.getByPlaceholder("alipay_global").fill(`qa_${id}`);
  await dlg.getByLabel(/前台展示名称/).fill(label);
  await dlg.getByRole("combobox", { name: "驱动类型" }).click();
  await page.getByRole("option", { name: "manual_im" }).click();
  await dlg.getByPlaceholder("kingcigar_cs").fill("qa_support");
  await dlg.getByPlaceholder("+41 79 000 00 00").fill("+41 79 123 45 67");
  await dlg.getByRole("combobox", { name: "驱动类型" }).click();
  await page.getByRole("option", { name: "custom_hosted" }).click();
  await dlg.getByLabel("API 地址").fill("https://example.test/api");
  await dlg.getByLabel("Hosted Checkout URL").fill("https://example.test/checkout");
  await dlg.getByLabel("Merchant / Public Key").fill("test-merchant");
  await dlg.getByPlaceholder("输入 Secret Key").fill(randomUUID());
  await dlg.getByPlaceholder("输入 Webhook Secret").fill(randomUUID());
  await dlg.getByRole("button", { name: "保存配置", exact: true }).click();
  await expect(dlg).toHaveCount(0);
  const card = page.locator("section").filter({ hasText: label }).last();
  await card.getByText("编辑渠道").click();
  await expect(dlg.getByLabel(/前台展示名称/)).toHaveValue(label);
  await dlg.getByLabel(/前台展示名称/).fill(`${label}修改`);
  await dlg.getByRole("button", { name: "保存配置", exact: true }).click();
  await expect(card).toContainText(`${label}修改`);
  await card.getByText("删除", { exact: true }).click();
  await dlg.getByRole("button", { name: "确认删除渠道", exact: true }).click();
  await expect(card).toHaveCount(0);
});

test("attributed order, CRM, partner report filters and partial settlement", async ({ page }) => {
  test.setTimeout(90000);
  const dlg = await openAdmin(page, "/customers");
  const id = randomUUID().slice(0, 8);
  const email = `ref-${id}@example.test`;
  const product = await api.GET("/v1/products/{slug}", {
    params: { path: { slug: "oliva-serie-v-melanio-no-4" } },
  });
  if (!product.data) throw new Error("Missing seed product");
  const items = [{ sku_id: product.data.sku.id, bundle_qty: 1, quantity: 1 }];
  const quote = await api.POST("/v1/cart/quote", {
    body: { locale: "zh", currency: "HKD", items, discount_code: "" },
  });
  if (!quote.data) throw new Error("Order quote unavailable");
  const checkout = await api.POST("/v1/orders", {
    params: { header: { "Idempotency-Key": randomUUID() } },
    body: {
      locale: "zh",
      currency: "HKD",
      customer_email: email,
      customer_phone: "+8613800000000",
      customer_name: "分销买家",
      quote_version: quote.data.quote_version,
      shipping_country: "CN",
      shipping_state: "广东省",
      shipping_city: "深圳市",
      shipping_address_line1: "测试路 1 号",
      shipping_postal_code: "518000",
      shipping_preference: "standard_sealed",
      order_note: "",
      discount_code: "",
      referral_code: "HZ666",
      channel_code: "online_store",
      items,
    },
  });
  if (!checkout.data) throw new Error("Order setup failed");
  const number = checkout.data.order_number;
  const confirm = await api.POST("/v1/orders/{order_number}/demo-confirm", {
    params: { path: { order_number: number } },
    body: { email },
  });
  expect(confirm.data?.status).toBe("paid");
  await page.reload();
  const customer = page.getByRole("row").filter({ hasText: email });
  await customer.getByText("档案").click();
  await expect(dlg).toContainText(number);
  await dlg.locator("[name=note]").fill("短信通知");
  await dlg.locator("[name=tags]").fill("QA,二次回访");
  await dlg.getByText("保存", { exact: true }).click();
  await expect(customer).toContainText("二次回访");
  await page.locator('#admin-nav a[href="/agents"]').click();
  const partner = page.getByRole("row").filter({ hasText: "HZ666" }).first();
  await partner.getByText("利润报表").click();
  await expect(dlg).toContainText(number);
  await dlg.getByText(/^下级团队 \(/).click();
  await expect(dlg).not.toContainText(number);
  await dlg.getByText(/^直推 \(/).click();
  await expect(dlg).toContainText(number);
  await dlg.getByLabel("关闭弹窗").click();
  await partner.getByText("佣金结算").click();
  const amount = dlg.getByPlaceholder("0.00");
  await amount.fill("0.00");
  await expect(dlg.getByText("核对付款")).toBeDisabled();
  await amount.fill("1.00");
  await dlg.getByText("核对付款").click();
  await dlg.getByText("返回修改").click();
  await dlg.getByText("核对付款").click();
  await dlg.getByText("确认已付款").click();
  await expect(dlg).toContainText("付款已登记");
  await expect(dlg).toContainText("HK$1.00");
  await dlg.getByText("填入全部余额").click();
  await expect(amount).not.toHaveValue("");
});

test("read articles and policy pages in multiple languages with back navigation", async ({
  page,
}) => {
  test.setTimeout(120000);
  for (const locale of ["zh", "en", "ja", "ko"]) {
    await page.goto(`${shop}/${locale}/blog`);
    const link = page.locator('main a[href*="/blog/"]').first();
    await link.click();
    await expect(page).toHaveURL(/\/blog\/[^/]+$/);
    await expect(page.locator("main article h1")).toBeVisible();
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.goBack();
    await expect(link).toBeVisible();
    await page.goto(`${shop}/${locale}/pages/about`);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("main h1").first()).toBeVisible();
  }
});

test("SKU gallery uploads, keyboard preview, primary image and removal", async ({ page }) => {
  test.setTimeout(90000);
  const editor = await openAdmin(page, "/catalog");
  const sku = `GALLERY-${randomUUID().slice(0, 8).toUpperCase()}`;
  await page.getByRole("button", { name: "新增 SKU" }).click();
  await editor.getByRole("combobox", { name: "品牌", exact: true }).click();
  await page
    .getByRole("option", { name: /Davidoff/i })
    .first()
    .click();
  await editor.getByLabel("SKU 展示名称").fill(sku);
  await editor.getByLabel(/SKU 编码/).fill(sku);
  await editor.getByLabel(/销售价/).fill("19.00");
  await editor.getByLabel(/采购成本/).fill("9");
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iIP8AAAAASUVORK5CYII=",
    "base64",
  );
  const files = editor.locator('input[type="file"]');
  const previews = editor.getByRole("button", { name: /^预览图片 uploads/ });
  const drop = editor.locator("button[aria-controls]").filter({ hasText: "拖拽或点击" });
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  for (const type of ["dragenter", "dragover", "dragleave", "dragenter", "drop"]) {
    await drop.dispatchEvent(type, { dataTransfer });
  }
  await dataTransfer.dispose();
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), drop.click()]);
  await picker.setFiles({ name: "sku1.png", mimeType: "image/png", buffer: image });
  await expect(previews).toHaveCount(1);
  await files.setInputFiles({ name: "sku2.png", mimeType: "image/png", buffer: image });
  await expect(previews).toHaveCount(2);
  const primary = editor.getByPlaceholder(/products\/cohiba-siglo-vi/);
  const firstKey = await primary.inputValue();
  await primary.clear();
  await primary.fill(firstKey);
  await editor.getByRole("button", { name: "设为主图", exact: true }).click();
  await expect(primary).not.toHaveValue(firstKey);
  await editor
    .getByRole("button", { name: /^放大预览 uploads/ })
    .first()
    .click();
  const preview = page.getByRole("dialog", { name: /图片预览/ }).last();
  await preview.getByLabel("上一张").click();
  await expect(preview).toContainText("2/2");
  await preview.locator("button:has(img)").first().click();
  await expect(preview).toContainText("1/2");
  await preview.getByLabel("关闭弹窗").click();
  await previews.first().click();
  await expect(preview).toContainText("1/2");
  await page.keyboard.press("ArrowRight");
  await expect(preview).toContainText("2/2");
  await page.keyboard.press("ArrowLeft");
  await preview.getByLabel("下一张").click();
  await preview.getByRole("button", { name: "设为主图" }).click();
  await preview.getByRole("button", { name: "关闭", exact: true }).click();
  await editor.getByRole("button", { name: "保存 SKU 规格" }).click();
  await expect(editor).toHaveCount(0);
  await page.getByRole("button", { name: `预览 SKU 图片 · ${sku}` }).click();
  await editor.getByLabel("上一张").click();
  await editor.locator("button:has(img)").first().click();
  await editor.getByLabel("下一张").click();
  await editor.getByRole("button", { name: "设为该 SKU 主图" }).click();
  await expect(editor).toContainText("当前为主图");
  await editor.getByRole("button", { name: "上传 / 管理图库" }).click();
  await editor
    .getByRole("button", { name: /^删除图片 uploads/ })
    .first()
    .click();
  await expect(previews).toHaveCount(1);
  await editor.getByRole("button", { name: "保存 SKU 规格" }).click();
  await expect(editor).toHaveCount(0);
});

test("inspect slides, theme, content, footer and discard the local edits", async ({ page }) => {
  test.setTimeout(170000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openAdmin(page, "/storefront");
  await expect(page.getByText("真实商城预览已连接")).toBeVisible();
  const settings = page.getByRole("dialog", { name: "模块设置" });
  const open = async () => {
    await page.getByRole("button", { name: "模块设置", exact: true }).click();
    await expect(settings).toBeVisible();
  };
  const close = async () => {
    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();
  };
  const toggle = async (label: string) => {
    await settings.getByText(label, { exact: true }).click();
  };
  const fields = async (pairs: Record<string, string>) => {
    for (const [label, value] of Object.entries(pairs)) {
      const field = settings.getByRole("textbox", { name: label, exact: true });
      await field.fill(value);
      await expect(field).toHaveValue(value);
    }
  };
  await open();
  await toggle("添加轮播");
  await expect(settings.getByText("轮播页面（4）")).toBeVisible();
  await fields({
    "徽章文案 · ZH": "新到",
    "主标题 · ZH": "编辑校验",
    "副标题 · ZH": "精选",
    "主按钮文案 · ZH": "去购买",
    主按钮链接: "/shop",
    "次按钮文案 · ZH": "了解更多",
    次按钮链接: "/pages/terms",
  });
  await settings
    .getByPlaceholder("hero/swiss-bonded-vault.svg")
    .fill("hero/swiss-bonded-vault.svg");
  await settings.locator("button:has(img)").first().click();
  await toggle("显示此轮播");
  await settings.getByRole("button", { name: "上移轮播" }).last().click();
  await settings.getByRole("button", { name: "下移轮播" }).nth(2).click();
  await settings.getByText("编辑校验", { exact: true }).click();
  await toggle("删除此轮播");
  await expect(settings.getByText("轮播页面（3）")).toBeVisible();
  await toggle("在首页显示 Banner");
  await close();
  await page.getByRole("button", { name: "页眉与主题" }).click();
  await open();
  await settings.getByRole("combobox", { name: "主题预设" }).click();
  await page.getByRole("option", { name: "Bordeaux Reserve" }).click();
  await settings.getByLabel("选择强调色").fill("#112233");
  await settings.locator("input.font-mono").first().fill("#443322");
  await fields({ 中文公告: "限时配送" });
  for (const label of [
    "显示顶部公告栏",
    "我的账户入口",
    "订单查询入口",
    "语言选择器",
    "搜索功能",
    "收藏入口",
  ])
    await toggle(label);
  await close();
  await page.getByRole("button", { name: "添加图文模块" }).click();
  await open();
  await fields({
    "模块标题 · ZH": "内容测试",
    "模块副标题 · ZH": "验收",
    "正文内容 · ZH": "说明文字",
    "按钮文案 · ZH": "了解",
    按钮链接: "/shop",
    "图片 Object Key（可选）": "hero/swiss-bonded-vault.svg",
  });
  await toggle("在首页显示此模块");
  await toggle("删除自定义模块");
  await expect(settings.getByText("轮播页面（3）")).toBeVisible();
  await close();
  await page.getByRole("button", { name: "页脚", exact: true }).click();
  await open();
  await fields({
    客服邮箱: "help@example.test",
    客服微信: "WharfQA",
    总部地址: "总部",
    仓库信息: "一号仓",
    "品牌介绍标题 · ZH": "测试介绍",
    "品牌介绍 · ZH": "内容",
  });
  for (const [group, button, labels] of [
    ["合作伙伴名单", "添加合作伙伴", ["伙伴名称", "伙伴说明"]],
    ["品牌与政策链接", "添加政策链接", ["链接名称", "跳转链接"]],
    ["支付标识与版权", "添加支付标识", ["支付标识名称", "标识颜色"]],
  ] as const) {
    await toggle(group);
    const list = settings.locator("details").filter({ hasText: group });
    const entries = list.getByRole("button", { name: /删除第/ });
    const length = await entries.count();
    await toggle(button);
    await expect(entries).toHaveCount(length + 1);
    for (const label of labels)
      await list
        .getByLabel(label)
        .last()
        .fill(label === "跳转链接" ? "/shop" : label === "标识颜色" ? "#ffffff" : "测试");
    await entries.last().click();
    await expect(entries).toHaveCount(length);
    await toggle(group);
  }
  for (const label of ["官方合作伙伴", "品牌与政策导航", "联系信息", "支付方式与版权"])
    await toggle(label);
  await close();
  await expect(page.getByText("未保存", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "放弃修改" }).click();
  await expect(page.getByText("与线上一致", { exact: true })).toBeVisible();
});
