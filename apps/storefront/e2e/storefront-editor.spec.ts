import { expect, test } from "@playwright/test";
import { createApiClient } from "@repo/api-client";

const adminURL = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
const shopURL = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
const apiURL = process.env.E2E_API_URL ?? "http://localhost:18082";

test.use({ trace: "off", actionTimeout: 15_000 });

test("edit the real homepage, save a private draft, publish and discard later changes", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  const password = process.env.PRIMARY_ADMIN_PASSWORD ?? "";
  test.skip(!password, "Requires the local test administrator");
  await page.goto(`${adminURL}/storefront`);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page.getByText("真实商城预览已连接")).toBeVisible();

  const token = await page.evaluate(() => sessionStorage.getItem("kc.admin.session"));
  const api = createApiClient(apiURL, { headers: { Authorization: `Bearer ${token}` } });
  const { data: baseline } = await api.GET("/v1/admin/storefront/homepage");
  if (!baseline || baseline.dirty) throw new Error("A clean test workspace is required");
  let version = baseline.revision;
  const frame = page.frameLocator("iframe");
  const settings = page.getByRole("dialog", { name: "模块设置" });
  const headline = `轮播验收 ${Date.now()}`;
  const email = `support-${Date.now()}@example.com`;
  const footer = `页脚验收 ${Date.now()}`;
  const buyer = await context.newPage();
  try {
    await expect(settings).not.toBeVisible();
    await page.getByRole("button", { name: "全屏装修" }).click();
    const drawer = frame.getByRole("button", { name: "拖入图文模块", exact: true });
    await expect(drawer).toBeVisible();
    const messages = (await page.consoleMessages()).map((message) => message.text());
    expect(messages).not.toContainEqual(expect.stringContaining("prop on Drawer is deprecated"));
    expect(messages).not.toContainEqual(expect.stringMatching(/postMessage.*target origin/i));
    const banner = frame.locator('[data-puck-component="banner"]');
    await banner.getByRole("button", { name: "Next slide" }).click();
    await banner.getByLabel("更换轮播图片").setInputFiles({
      name: "banner.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iIP8AAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await expect(frame.locator('[data-preview-region="banner"] img')).toHaveAttribute(
      "src",
      /uploads\/storefront\/.+\.png$/,
    );
    const heroText = frame.getByRole("textbox", { name: "轮播主标题", exact: true });
    await heroText.hover();
    await expect(heroText).toHaveCSS("outline-style", "dashed");
    await expect(heroText).toHaveCSS("user-select", "text");
    await heroText.click();
    await expect(heroText).toBeFocused();
    await heroText.press("ControlOrMeta+a");
    expect(await heroText.evaluate(() => window.getSelection()?.toString())).toBe(
      await heroText.textContent(),
    );
    await heroText.fill(headline);
    await heroText.press("Enter");
    await heroText.click();
    await heroText.fill("临时修改");
    await heroText.press("Escape");
    await expect(heroText).toHaveText(headline);
    await banner.getByRole("button", { name: "Previous slide" }).click();
    await expect(heroText).not.toHaveText(headline);
    await banner.getByRole("button", { name: "Next slide" }).click();
    await expect(heroText).toHaveText(headline);

    await page.getByRole("button", { name: "页脚", exact: true }).click();
    await frame.getByRole("textbox", { name: "客服邮箱", exact: true }).fill(email);
    await frame.getByRole("textbox", { name: "客服微信", exact: true }).fill("");
    const policy = frame.locator("footer .cw-inline-link").first();
    await policy.getByRole("textbox").fill("配送说明");
    await policy.hover();
    await policy.getByRole("button", { name: "编辑跳转链接" }).click();
    const linkForm = frame.getByRole("form", { name: "编辑跳转链接" });
    await linkForm.getByRole("textbox").fill("/pages/terms");
    await linkForm.getByRole("button", { name: "应用" }).click();
    const about = frame.locator('footer [data-inline-field="aboutBody"]');
    await about.fill(footer);
    await expect(about).toHaveText(footer);

    const highlights = frame.locator('[data-puck-component="quick-strip"]');
    const serviceTitle = highlights.locator('[data-inline-field="title"]').first();
    await serviceTitle.fill("跨境配送验收");
    const serviceBody = highlights.locator('[data-inline-field="body"]').first();
    await serviceBody.click();
    await serviceBody.press("ControlOrMeta+End");
    await page.keyboard.insertText(" · 保税仓");
    await expect(serviceBody).toContainText(" · 保税仓");
    await banner.evaluate((element) => element.scrollIntoView({ block: "start" }));
    const handle = frame.locator("[data-puck-drag-handle]:visible").first();
    await handle.dragTo(banner, { targetPosition: { x: 210, y: 80 }, steps: 10, timeout: 40_000 });
    await expect(frame.locator("[data-puck-component]").first()).toHaveAttribute(
      "data-puck-component",
      "quick-strip",
    );
    await drawer.evaluate((element) => element.scrollIntoView({ block: "start" }));
    await drawer.dragTo(highlights, {
      targetPosition: { x: 5, y: 52 },
      steps: 18,
      timeout: 40_000,
    });
    const custom = frame.locator('[data-puck-component^="custom-"]');
    await custom.getByRole("textbox", { name: "模块标题" }).fill("本次验收图文");
    await custom.getByRole("textbox", { name: "图文正文" }).fill("直接在页面书写正文");
    await expect(settings).not.toBeVisible();
    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.getByText("草稿未发布", { exact: true })).toBeVisible();
    version++;
    await buyer.goto(`${shopURL}/zh`);
    await expect(buyer.locator("[data-puck-preview]")).toHaveCount(0);
    await expect(buyer.getByRole("contentinfo")).not.toContainText(footer);

    await expect(buyer.getByRole("contentinfo")).not.toContainText(email);
    await expect(
      buyer.locator("[contenteditable=true], [data-inline-control], [data-inline-field]"),
    ).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("真实商城预览已连接")).toBeVisible();
    await expect(frame.getByText(footer, { exact: true })).toBeAttached();
    await page.getByRole("button", { name: "发布上线" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("内容模块顺序");
    await dialog.getByRole("button", { name: "确认发布" }).click();
    await expect(page.getByText("与线上一致", { exact: true })).toBeVisible();
    version++;
    await buyer.reload();
    await expect(buyer.getByRole("contentinfo")).toContainText(footer);
    await expect(buyer.getByText("跨境配送验收", { exact: true })).toBeVisible();
    await expect(buyer.getByText("直接在页面书写正文", { exact: true })).toBeVisible();
    await expect(buyer.getByRole("contentinfo")).not.toContainText("专属客服微信");
    await expect(buyer.getByRole("link", { name: "配送说明", exact: true })).toHaveAttribute(
      "href",
      "/zh/pages/terms",
    );
    await buyer.goto(`${shopURL}/en/shop`);
    await expect(buyer.getByRole("link", { name: email, exact: true })).toHaveAttribute(
      "href",
      `mailto:${email}`,
    );
    await expect(buyer.getByRole("link", { name: "配送说明", exact: true })).toHaveCount(0);
    await expect(buyer.getByRole("contentinfo")).not.toContainText(footer);

    await page.getByRole("button", { name: "页脚", exact: true }).click();
    await about.fill("待放弃的修改");
    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.getByText("草稿未发布", { exact: true })).toBeVisible();
    version++;
    await page.getByRole("button", { name: "放弃修改" }).click();
    await expect(about).toHaveText(footer);
    version++;

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText("预览", { exact: true }).click();
    await page.locator('[aria-label="Mobile"]').first().click();
    await expect(page.locator("iframe")).toHaveCSS("width", "390px");
    await page.getByLabel("预览语言").getByText("EN", { exact: true }).click();
    await expect(frame.locator("html")).toHaveAttribute("lang", "en");
    await expect(frame.getByText(footer, { exact: true })).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCSS("width", "390px");
  } finally {
    // Restore only our own last revision. A concurrent writer keeps their work.
    if (version > baseline.revision) {
      const restored = await api.POST("/v1/admin/storefront/homepage/publish", {
        body: { expected_revision: version, revision: baseline.published },
      });
      expect(restored.response.ok).toBe(true);
    }
    await buyer.close();
  }
});

test("edit primary navigation from the storefront preview and publish to desktop and mobile", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const password = process.env.PRIMARY_ADMIN_PASSWORD ?? "";
  test.skip(!password, "Requires the local test administrator");
  await page.goto(`${adminURL}/storefront`);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  await expect(page.getByText("真实商城预览已连接")).toBeVisible();

  const token = await page.evaluate(() => sessionStorage.getItem("kc.admin.session"));
  const api = createApiClient(apiURL, { headers: { Authorization: `Bearer ${token}` } });
  const { data: baseline } = await api.GET("/v1/admin/storefront/homepage");
  if (!baseline || baseline.dirty || baseline.published.layout.header.navigation) {
    throw new Error("Requires an isolated workspace with the original navigation");
  }
  let version = baseline.revision;
  const preview = page
    .frameLocator("iframe")
    .getByRole("navigation", { name: "Primary navigation" });
  const inspector = page.getByRole("complementary", { name: "选中区域属性" });
  const label = inspector.getByLabel("导航名称 · ZH");
  const buyer = await context.newPage();
  const desktop = buyer.getByRole("navigation", { name: "Primary navigation" });
  try {
    const shop = preview.locator('[data-editor-region="navigation:shop"]');
    await shop.getByRole("textbox").fill("精选清单");
    await shop.hover();
    await shop.getByRole("button", { name: "编辑跳转链接" }).click();
    const destination = page.frameLocator("iframe").getByRole("form", { name: "编辑跳转链接" });
    await destination.getByRole("textbox").fill("/shop?q=reserve");
    await destination.getByRole("button", { name: "应用" }).click();
    const menuLabel = preview.locator(
      '[data-editor-region="navigation:cigars"] [data-inline-field="label"]',
    );
    await preview
      .locator('[data-editor-region="navigation:origins"] [data-inline-field="label"]')
      .fill("产地直达");
    await menuLabel.fill("雪茄分类");
    await page.getByRole("button", { name: "主导航入口", exact: true }).click();
    await page.getByRole("button", { name: "模块设置", exact: true }).click();
    await inspector.getByRole("button", { name: "添加入口" }).click();
    await inspector.getByRole("combobox", { name: "入口类型" }).click();
    await page.getByRole("option", { name: "品牌", exact: true }).click();
    await inspector.getByRole("combobox", { name: "目标品牌" }).click();
    await page.getByRole("option", { name: "COHIBA", exact: true }).click();
    await label.fill("古巴推荐");
    await inspector.getByRole("switch", { name: "显示此入口" }).click();
    await inspector.getByRole("button", { name: "添加入口" }).click();
    await label.fill("品鉴指南");
    await inspector.getByLabel("跳转链接").fill("/blog");
    const order = inspector.getByRole("list", { name: "导航入口顺序" });
    const newEntry = order
      .getByRole("listitem")
      .filter({ has: page.getByRole("button", { name: "品鉴指南", exact: true }) });
    await newEntry
      .locator(".cursor-grab")
      .dragTo(order.getByRole("listitem").first(), { steps: 15 });
    await page.getByRole("button", { name: "关闭弹窗" }).click();
    await expect(preview.locator("[data-editor-region]").first()).toContainText("品鉴指南");

    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.getByText("草稿未发布", { exact: true })).toBeVisible();
    version++;
    await buyer.goto(`${shopURL}/zh/shop`);
    await expect(desktop.getByRole("link", { name: "全部商品" })).toBeVisible();
    await expect(desktop.getByRole("link", { name: "品鉴指南" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("真实商城预览已连接")).toBeVisible();
    await expect(preview.locator("[data-editor-region]").first()).toContainText("品鉴指南");
    await page.getByRole("button", { name: "发布上线" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("主导航入口");
    await dialog.getByRole("button", { name: "确认发布" }).click();
    await expect(page.getByText("与线上一致", { exact: true })).toBeVisible();
    version++;

    await buyer.reload();
    await expect(desktop.locator("[data-editor-region]").first()).toHaveText("品鉴指南");
    await expect(desktop.getByRole("link", { name: "精选清单" })).toHaveAttribute(
      "href",
      "/zh/shop?q=reserve",
    );
    await buyer.goto(`${shopURL}/en`);
    await expect(desktop.getByRole("link", { name: "Shop All" })).toHaveAttribute(
      "href",
      "/en/shop?q=reserve",
    );
    await buyer.setViewportSize({ width: 390, height: 844 });
    await buyer.goto(`${shopURL}/zh`);
    await buyer.getByRole("button", { name: "Toggle navigation menu" }).click();
    const mobile = buyer.getByRole("navigation", { name: "Mobile navigation" });
    await expect(mobile.locator("[data-editor-region]").first()).toHaveText("品鉴指南");
    await expect(mobile.getByRole("link", { name: "古巴推荐" })).toHaveCount(0);
    await mobile.getByRole("button", { name: "产地直达" }).click();
    await expect(mobile.locator('a[href="/zh/shop?origin=CU"]')).toContainText("古巴");
    const menu = mobile.getByRole("button", { name: "雪茄分类" });
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(mobile.locator('a[href="/zh/shop?brand=COHIBA"]')).toBeVisible();
    await page.getByRole("button", { name: "主导航入口", exact: true }).click();
    await page.getByRole("button", { name: "模块设置", exact: true }).click();
    await order.getByRole("button", { name: "品鉴指南", exact: true }).click();
    await expect(label).toHaveValue("品鉴指南");
    await inspector.getByRole("button", { name: "删除入口" }).click();
    await page.getByRole("button", { name: "关闭弹窗" }).click();
    await expect(preview.getByText("品鉴指南", { exact: true })).toHaveCount(0);
    await expect(mobile.getByRole("link", { name: "品鉴指南" })).toBeVisible();
  } finally {
    if (version > baseline.revision) {
      const restored = await api.POST("/v1/admin/storefront/homepage/publish", {
        body: { expected_revision: version, revision: baseline.published },
      });
      expect(restored.response.ok).toBe(true);
    }
    await buyer.close();
  }
});
