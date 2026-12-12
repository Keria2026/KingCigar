import { expect, type Page } from "@playwright/test";
import { adminPassword, button, choose, dialog, login, test } from "./journey";
import { requireLocalStack } from "./manual-gateway";

test.use({ actionTimeout: 17000, viewport: { width: 1600, height: 980 } });
test.skip(!adminPassword, "Requires the isolated administrator");
test.beforeEach(() => requireLocalStack());

const connected = (page: Page) => page.getByText("真实商城预览已连接", { exact: true });

test("all visible homepage text and link controls accept edits and restore them with Escape", async ({
  page,
}) => {
  test.setTimeout(240000);
  await login(page, "/storefront");
  await expect(connected(page)).toBeVisible();
  const frame = page.frameLocator("iframe[title='商城草稿实时预览']");
  await expect(frame.getByRole("textbox", { name: "轮播主标题", exact: true })).toBeVisible();
  await expect(frame.getByRole("textbox", { name: "客服邮箱", exact: true })).toBeVisible();
  const fields = frame.locator("[data-inline-field]:visible");
  const links = frame.locator(".cw-inline-link-trigger:visible");
  const form = frame.getByRole("form", { name: "编辑跳转链接" });
  const initial = await fields.allTextContents();
  const destinations = await links.count();
  expect(initial.length).toBeGreaterThan(20);
  expect(destinations).toBeGreaterThan(4);
  for (const [index, original] of initial.entries()) {
    const field = fields.nth(index);
    const label = await field.getAttribute("aria-label");
    await test.step(`Edit and restore ${index + 1} · ${label}`, async () => {
      await field.click();
      await expect(field).toBeFocused();
      await field.fill("编辑验收");
      await expect(field).toHaveText("编辑验收");
      await field.press("Escape");
      await expect(field).toHaveText(original);
      await expect(field).not.toBeFocused();
    });
  }
  for (let index = 0; index < destinations; index++) {
    const trigger = links.nth(index);
    await test.step(`Open and cancel destination ${index + 1}`, async () => {
      await trigger.hover();
      await expect(trigger).toHaveCSS("opacity", "1");
      await trigger.click();
      const input = form.getByRole("textbox");
      await expect(input).toBeFocused();
      const original = await input.inputValue();
      await input.fill("/shop?q=temporary");
      await input.press("Escape");
      await expect(form).toHaveCount(0);
      await trigger.click();
      await expect(input).toHaveValue(original);
      await input.press("Escape");
      await expect(form).toHaveCount(0);
    });
  }
  await expect(fields).toHaveText(initial);
  await expect(links).toHaveCount(destinations);
  await expect(connected(page)).toBeVisible();
  await test.info().attach("inline-controls", {
    contentType: "application/json",
    body: JSON.stringify({ fields: initial.length, destinations }),
  });
});

test("publish and reset a single service-page translation and verify sales-channel settings", async ({
  page,
}) => {
  test.setTimeout(110000);
  await login(page, "/storefront");
  await expect(connected(page)).toBeVisible();
  const main = page.locator("main");
  const modal = dialog(page);
  const language = main.getByRole("combobox", { name: "语言版本" });
  const target = main.getByRole("combobox", { name: "页面", exact: true });
  for (const item of ["正品保证", "湿度保障", "隐私政策", "服务条款", "物流与清关", "关于我们"]) {
    await choose(page, target, item);
    await expect(target).toContainText(item);
  }
  for (const lang of ["日本語", "한국어", "English"]) {
    await choose(page, language, lang);
    await expect(language).toContainText(lang);
  }
  const preview = main.getByRole("link", { name: "预览已发布页面" });
  await expect(preview).toHaveAttribute("href", /\/en\/pages\/about$/);
  const edit = button(main, "编辑页面内容");
  await expect(edit).toBeEnabled();
  const reset = button(main, "恢复默认内置内容");
  await expect(reset).toHaveCount(0);
  await edit.click();
  const title = "A visit to the humidor";
  await modal.getByLabel("页面标题").fill(title);
  await modal.getByLabel("副标题摘要").fill("A guide for visitors");
  await modal
    .locator("textarea[name=content]")
    .fill("An isolated English service page for testing.\n\nAnother paragraph.");
  await button(modal, "发布页面").click();
  await expect(modal).toBeHidden();
  await expect(reset).toBeVisible();
  const [popup] = await Promise.all([page.waitForEvent("popup"), preview.click()]);
  try {
    await expect(popup.locator("main")).toContainText(title);
    await expect(popup.locator("main")).toContainText("Another paragraph.");
    await reset.click();
    await button(modal, "确认恢复").click();
    await expect(reset).toHaveCount(0);
    await popup.reload();
    await expect(popup.locator("main h1").first()).not.toHaveText(title);
  } finally {
    await popup.close();
  }
  const open = button(main, "渠道设置").last();
  await open.click();
  const switches = modal.getByRole("switch");
  await expect(switches).toHaveCount(2);
  for (const label of ["启用销售渠道", "自动同步库存"]) {
    const control = modal.getByRole("switch", { name: label });
    const before = await control.getAttribute("aria-checked");
    await modal.getByText(label, { exact: true }).click();
    await expect(control).not.toHaveAttribute("aria-checked", before ?? "");
    await modal.getByText(label, { exact: true }).click();
    await expect(control).toHaveAttribute("aria-checked", before ?? "");
  }
  const utm = modal.locator("input[name=utm]");
  const previous = await utm.inputValue();
  await utm.fill("localqa");
  await button(modal, "保存").click();
  await expect(modal).toBeHidden();
  await page.reload();
  await open.click();
  await expect(utm).toHaveValue("localqa");
  await utm.fill(previous);
  await button(modal, "保存").click();
  await expect(modal).toBeHidden();
});

test("reconnect the preview, recover navigation data, move modules and recover from a conflicting draft", async ({
  page,
}) => {
  test.setTimeout(155000);
  const workspace = "**/v1/admin/storefront/homepage";
  const frameSrc = "**/zh?previewSession=*";
  const brands = "**/v1/brands*";
  const fail = async (url: string) =>
    page.route(url, (r) => r.fulfill({ status: 408, json: { detail: "timeout" } }));
  await fail(workspace);
  await page.route(frameSrc, (r) =>
    r.fulfill({ status: 200, contentType: "text/html", body: "<p>Offline</p>" }),
  );
  await login(page, "/storefront");
  const main = page.locator("main");
  const modal = dialog(page);
  const reload = button(main, "重新加载");
  await expect(reload).toBeVisible({ timeout: 22000 });
  await page.unroute(workspace);
  await reload.click();
  await expect(button(main, "重新连接")).toBeVisible({ timeout: 24000 });
  await page.unroute(frameSrc);
  await button(main, "重新连接").click();
  await expect(connected(page)).toBeVisible();
  await page.setViewportSize({ width: 900, height: 850 });
  const panels = page.getByRole("radiogroup", { name: "装修面板" });
  await panels.getByText("结构", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "页面结构" })).toBeVisible();
  await panels.getByText("预览", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "页面结构" })).toBeHidden();
  await page.setViewportSize({ width: 1600, height: 980 });
  const items = main.locator("li[draggable=true]");
  const hero = items.filter({ hasText: "Banner 主视觉" });
  await expect(items.first()).toContainText("Banner 主视觉");
  await button(hero, "下移").click();
  await expect(items.nth(1)).toContainText("Banner 主视觉");
  await button(hero, "上移").click();
  await expect(items.first()).toContainText("Banner 主视觉");
  await button(hero, "隐藏模块").click();
  await button(hero, "显示模块").click();
  await hero.dragTo(items.nth(2), { steps: 25 });
  await expect(items.first()).not.toContainText("Banner 主视觉");
  await button(hero, "Banner 主视觉").click();
  await button(main, "模块设置").click();
  const upload = modal.locator("input[type=file]");
  await upload.setInputFiles({
    name: "edit.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iIP8AAAAASUVORK5CYII=",
      "base64",
    ),
  });
  const image = modal.getByPlaceholder("hero/swiss-bonded-vault.svg");
  await expect(image).toHaveValue(/uploads\/storefront\//);
  await image.fill("hero/swiss-bonded-vault.svg");
  await modal.getByRole("textbox", { name: "主按钮链接", exact: true }).fill("/shop?new=1");
  await button(modal, "关闭弹窗").click();
  await fail(brands);
  await button(main, "页眉与主题").click();
  await button(main, "模块设置").click();
  await button(modal, "编辑主导航入口").click();
  const order = modal.getByRole("list", { name: "导航入口顺序" });
  const choices = order.locator("button[aria-pressed]");
  const originalCount = await choices.count();
  await choices.nth(1).click();
  await expect(choices.nth(1)).toHaveAttribute("aria-pressed", "true");
  await button(order, "下移入口").first().click();
  await button(order, "上移入口").nth(1).click();
  await button(modal, "添加入口").click();
  await expect(choices).toHaveCount(originalCount + 1);
  await button(modal, "删除入口").click();
  await expect(choices).toHaveCount(originalCount);
  await button(modal, "添加入口").click();
  const kind = modal.getByRole("combobox", { name: "入口类型" });
  await kind.click();
  await expect(page.getByRole("option", { name: "品牌", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  const retry = button(modal, /品牌列表加载失败/);
  await expect(retry).toBeVisible({ timeout: 20000 });
  await page.unroute(brands);
  await retry.click();
  await expect(retry).toBeHidden();
  await choose(page, kind, "品牌");
  await choose(page, modal.getByRole("combobox", { name: "目标品牌" }), "COHIBA");
  await modal.getByLabel("导航名称 · ZH").fill("推荐品牌");
  await button(modal, "关闭弹窗").click();
  await button(main, "发布上线").click();
  await button(modal, "关闭弹窗").click();
  await expect(modal).toBeHidden();
  await button(main, "发布上线").click();
  await button(modal, "继续编辑").click();
  await expect(modal).toBeHidden();
  await page.route(workspace, (r) =>
    r.request().method() === "PUT"
      ? r.fulfill({ status: 409, json: { detail: "草稿冲突" } })
      : r.continue(),
  );
  await button(main, "保存草稿").click();
  await expect(main.getByRole("alert")).toContainText("草稿冲突");
  await page.unroute(workspace);
  await button(main, "加载最新版本").click();
  await expect(page.getByText("与线上一致", { exact: true })).toBeVisible();
  await expect(items.first()).toContainText("Banner 主视觉");
  await expect(button(main, "保存草稿")).toBeDisabled();
});

test("inline composition, link cancellation, colour and image control, on-canvas settings and discard", async ({
  page,
}) => {
  test.setTimeout(115000);
  await login(page, "/storefront");
  await expect(connected(page)).toBeVisible();
  const frame = page.frameLocator("iframe[title='商城草稿实时预览']");
  const main = page.locator("main");
  const modal = dialog(page);
  const devices = page.getByRole("radiogroup", { name: "预览设备" });
  for (const name of ["Mobile", "Tablet", "Desktop"]) {
    const device = devices.getByRole("radio", { name });
    await device.click();
    await expect(device).toHaveAttribute("aria-checked", "true");
    const nav = frame.getByRole("button", { name: "Toggle navigation menu" });
    if (name === "Mobile") await expect(nav).toBeVisible();
    if (name === "Desktop") await expect(nav).toBeHidden();
  }
  const heroText = frame.getByRole("textbox", { name: "轮播主标题", exact: true });
  await expect(heroText).toBeVisible();
  const headline = await heroText.textContent();
  const banner = frame.locator('[data-puck-component="banner"]');
  await button(banner, "Next slide").click();
  await expect(heroText).not.toHaveText(headline ?? "");
  await button(banner, "Previous slide").click();
  await expect(heroText).toHaveText(headline ?? "");
  await heroText.click();
  await heroText.press("ControlOrMeta+a");
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.imeSetComposition", {
      text: "xin",
      selectionStart: 3,
      selectionEnd: 3,
    });
    await session.send("Input.insertText", { text: "新到雪茄" });
  } finally {
    await session.detach();
  }
  await heroText.press("Tab");
  await expect(heroText).toHaveText("新到雪茄");
  await button(main, "页眉与主题").click();
  const header = frame.locator('[data-preview-region="header"]');
  await header.hover();
  await header
    .getByRole("button", { name: /· 设置/ })
    .first()
    .click();
  await expect(button(modal, "编辑主导航入口")).toBeVisible();
  await button(modal, "关闭弹窗").click();
  await header.hover();
  await frame.getByRole("button", { name: "导航设置", exact: true }).first().click();
  await expect(modal.getByRole("list", { name: "导航入口顺序" })).toBeVisible();
  await button(modal, "关闭弹窗").click();
  const pick = page.waitForEvent("filechooser");
  await frame.getByLabel("更换店铺标志").click();
  const chooser = await pick;
  await chooser.setFiles([]);
  await button(main, "页脚").click();
  const field = frame.getByRole("textbox", { name: "客服邮箱", exact: true });
  await field.fill("info@example.test");
  const policy = frame.locator("footer .cw-inline-link").first();
  await policy.hover();
  await policy.getByRole("button", { name: "编辑跳转链接" }).click();
  const form = frame.getByRole("form", { name: "编辑跳转链接" });
  await form.getByRole("textbox").fill("/shop?on_sale=1");
  await form.getByRole("textbox").press("Escape");
  await expect(form).toHaveCount(0);
  const colour = frame.getByLabel("支付标识颜色").first();
  await colour.fill("#125479");
  await expect(colour).toHaveValue("#125479");
  await button(main, "放弃修改").click();
  await expect(page.getByText("与线上一致", { exact: true })).toBeVisible();
  await expect(heroText).not.toHaveText("新到雪茄");
});
