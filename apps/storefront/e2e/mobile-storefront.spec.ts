import { expect, type Locator, type Page, test } from "@playwright/test";

test.use({
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  viewport: { width: 390, height: 844 },
  locale: "zh-CN",
  actionTimeout: 20000,
});

const portraits = [
  [320, 568],
  [360, 640],
  [360, 780],
  [375, 667],
  [375, 812],
  [384, 854],
  [390, 844],
  [393, 852],
  [402, 874],
  [412, 915],
  [414, 896],
  [428, 926],
  [430, 932],
  [440, 956],
] as const;
const landscapes = [
  [568, 320],
  [667, 375],
  [844, 390],
  [915, 412],
  [932, 430],
] as const;

const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const problems: string[] = [];
  errors.set(page, problems);
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 500 && r.url().includes("/v1/"))
      problems.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

async function aligned(page: Page) {
  // Drawer transforms deliberately start outside the viewport. Check the
  // settled geometry after a rotation, retaining the offending bounds on failure.
  const overflow = () =>
    page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return Array.from(
        document.querySelectorAll<HTMLElement>(
          ".store-masthead, .store-tools, main, .sku-grid, .sku-card, .shop-tools, dialog[open], dialog[open] > *, main form",
        ),
      )
        .filter(
          (el) =>
            el.clientWidth &&
            (el.scrollWidth > el.clientWidth + 1 ||
              el.getBoundingClientRect().right > width + 1 ||
              el.getBoundingClientRect().left < -1),
        )
        .map((el) => [
          el.tagName,
          el.className,
          el.scrollWidth,
          el.clientWidth,
          el.getBoundingClientRect().left,
          el.getBoundingClientRect().right,
          width,
        ]);
    });
  // A cold browser may not deliver the first layout sample within the drawer
  // animation window. Only start the settling clock after measuring a mismatch.
  const initial = await overflow();
  if (initial.length) {
    await expect
      .poll(overflow, {
        message: `${page.url()} initial bounds: ${JSON.stringify(initial)}`,
        timeout: 1800,
      })
      .toEqual([]);
  }
}
async function reachable(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 0.99 });
  await expect
    .poll(() =>
      control.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const center = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        return rect.width >= 43.5 && rect.height >= 43.5 && !!center && node.contains(center);
      }),
    )
    .toBe(true);
}
const cards = (page: Page) => page.locator("main .sku-grid article");
const trigger = (page: Page) => page.getByRole("button", { name: "Toggle navigation menu" });
const menu = (page: Page) => page.getByRole("navigation", { name: "Mobile navigation" });
const quick = (page: Page) => cards(page).first().getByRole("button", { name: "快速预览" });

test("phone portrait and landscape layout, hit areas, menu placement, preview and rotation", async ({
  page,
}, info) => {
  test.setTimeout(190000);
  await page.goto("/zh/shop");
  await expect(cards(page)).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const [width, height] of [...portraits, ...landscapes]) {
    await test.step(`${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await expect(cards(page)).toHaveCount(4);
      await aligned(page);
      const layout = await cards(page).evaluateAll((rows) =>
        rows.map((el) => {
          const r = el.getBoundingClientRect();
          return [Math.round(r.left), Math.round(r.top), Math.round(r.bottom)];
        }),
      );
      const portrait = width < height;
      expect(new Set(layout.map((r) => r[0])).size).toBe(portrait ? 2 : 4);
      expect(new Set(layout.map((r) => r[1])).size).toBe(portrait ? 2 : 1);
      expect
        .soft(layout[3]?.[2], `four cards fit on ${width}x${height}`)
        .toBeLessThanOrEqual(height + 1);
      if ([320, 375, 390, 430, 568, 844].includes(width))
        await page.screenshot({
          animations: "disabled",
          scale: "css",
          path: info.outputPath(`catalog-${width}x${height}.png`),
        });
      await reachable(cards(page).first().getByRole("button", { name: /收藏/ }));
      await reachable(quick(page));
      await reachable(
        cards(page)
          .last()
          .getByRole("button", { name: /加入购物袋|售罄/ }),
      );
      await reachable(trigger(page));
      await reachable(page.getByRole("banner").getByRole("button", { name: /购物袋/ }));
      await trigger(page).tap();
      const nav = menu(page);
      const regions = nav.getByRole("button", { name: "产区" });
      await reachable(regions);
      await nav.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished));
      });
      const brands = await nav.getByRole("button", { name: "品牌" }).boundingBox();
      const area = await regions.boundingBox();
      const all = await nav.getByRole("link", { name: "全部商品" }).boundingBox();
      const track = await nav.getByRole("link", { name: "订单追踪" }).boundingBox();
      expect([area?.y, all?.y, all?.x]).toEqual([brands?.y, track?.y, area?.x]);
      await regions.tap();
      await expect(nav.locator('a[href$="origin=CU"]')).toContainText("古巴");
      if (width === 390)
        await page.screenshot({
          animations: "disabled",
          scale: "css",
          path: info.outputPath("origins.png"),
        });
      await trigger(page).tap();
      await expect(nav).toBeHidden();
      await quick(page).tap();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toContainText("HK$");
      await expect(sheet).toContainText("RG");
      await reachable(sheet.getByRole("button", { name: "Close modal" }));
      await reachable(sheet.getByRole("link", { name: "查看详情" }));
      await reachable(sheet.getByRole("button", { name: "加入购物袋" }));
      await aligned(page);
      if ([320, 390, 844].includes(width))
        await page.screenshot({
          animations: "disabled",
          scale: "css",
          path: info.outputPath(`preview-${width}.png`),
        });
      await sheet.getByRole("button", { name: "Close modal" }).tap();
      await expect(sheet).toBeHidden();
    });
  }
  for (const [width, height] of [
    [768, 1024],
    [820, 1180],
    [1024, 768],
    [1366, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => cards(page).count()).toBeGreaterThan(4);
    await aligned(page);
    if (width >= 1024) {
      const desktop = page.getByRole("navigation", { name: "Primary navigation" });
      await desktop.getByRole("button", { name: "产区" }).tap();
      await expect(desktop.locator('a[href$="origin=CU"]')).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(desktop.getByRole("button", { name: "产区" })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    }
  }
});

test("discover by origin and brand, page through the catalog and recover from an empty filter", async ({
  page,
}) => {
  test.setTimeout(110000);
  await page.goto("/zh/shop");
  const nav = menu(page);
  await expect(cards(page)).toHaveCount(4);
  await trigger(page).tap();
  await nav.getByRole("button", { name: "品牌" }).tap();
  await expect(nav.locator('a[href$="brand=COHIBA"]')).toBeVisible();
  await nav.getByRole("button", { name: "产区" }).tap();
  await expect(nav.locator('a[href$="brand=COHIBA"]')).toHaveCount(0);
  const cuba = nav.locator('a[href$="origin=CU"]');
  const count = (await cuba.locator("span").last().textContent()) ?? "";
  await cuba.tap();
  await expect(page).toHaveURL(/origin=CU/);
  await expect(nav).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("古巴");
  await expect(page.locator(".shop-heading")).toContainText(`${count} 款`);
  await quick(page).tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("古巴");
  await dialog.getByRole("button", { name: "Close modal" }).tap();
  await trigger(page).tap();
  await nav.getByRole("link", { name: "全部商品" }).tap();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  const pager = page.getByRole("navigation", { name: "商品分页" });
  const next = pager.getByRole("button", { name: "下一页" });
  const previous = pager.getByRole("button", { name: "上一页" });
  await expect(previous).toBeDisabled();
  const titles = cards(page).locator("h3 a");
  const first = await titles.allTextContents();
  const seen: string[] = [];
  const total = Number.parseInt(
    (await page.locator(".shop-heading [role=status]").textContent()) ?? "",
    10,
  );
  for (let i = 0; i < Math.ceil(total / 4); i++) {
    await expect(pager).toContainText(`${i + 1} / ${Math.ceil(total / 4)}`);
    await expect(titles).toHaveCount(Math.min(4, total - 4 * i));
    seen.push(
      ...(await titles.evaluateAll((links) => links.map((el) => el.getAttribute("href") ?? ""))),
    );
    if (i + 1 < Math.ceil(total / 4)) await next.tap();
  }
  expect(new Set(seen).size).toBe(total);
  await expect(next).toBeDisabled();
  await previous.tap();
  await expect(titles).toHaveCount(4);
  await page.getByRole("combobox", { name: "排序方式" }).tap();
  await page.getByRole("option", { name: "按价格由低到高" }).tap();
  await expect(page).toHaveURL(/sort=price_asc/);
  await expect(previous).toBeDisabled();
  expect(await titles.allTextContents()).not.toEqual(first);
  const filter = page.getByRole("button", { name: /条件筛选/ });
  await filter.tap();
  await expect(dialog).toBeVisible();
  const budget = dialog.getByRole("slider", { name: "预算上限" });
  await budget.press("Home");
  await expect(dialog.getByRole("button", { name: /查看 0 / })).toBeVisible();
  await dialog.getByRole("button", { name: /查看 0 / }).tap();
  await expect(page.getByText("未找到符合当前筛选条件的雪茄")).toBeVisible();
  await page.getByRole("button", { name: "重置筛选" }).first().tap();
  await expect(cards(page)).toHaveCount(4);
  await filter.tap();
  await dialog
    .getByRole("group", { name: "产地", exact: true })
    .getByRole("button", { name: /尼加拉瓜/ })
    .tap();
  await expect(page).toHaveURL(/origin=NI/);
  await dialog.getByRole("button", { name: /查看 \d+ 款/ }).tap();
  await expect(pager).toBeHidden();
  await expect(cards(page).first()).toBeVisible();
  await trigger(page).tap();
  await nav.getByRole("link", { name: "惊喜促销" }).tap();
  await expect(page).toHaveURL(/on_sale=1/);
  await trigger(page).tap();
  await nav.getByRole("link", { name: "最新上架" }).tap();
  await expect(page).toHaveURL(/new=1/);
  await aligned(page);
});

test("quick view, saved items, bag quantity, checkout validation and removal at 360px", async ({
  page,
}, info) => {
  test.setTimeout(85000);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/zh/shop?q=AF-DC-SDT-ROB-1");
  const item = cards(page).first();
  await expect(item).toBeVisible();
  const title = (await item.locator("h3").textContent()) ?? "";
  const heart = item.getByRole("button", { name: /收藏/ });
  await heart.tap();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  const header = page.getByRole("banner");
  await header.getByRole("link", { name: "收藏" }).tap();
  await expect(page).toHaveURL(/wishlist/);
  await expect(item).toContainText(title);
  await quick(page).tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("AF-DC-SDT-ROB-1");
  await dialog.getByRole("button", { name: "加入购物袋" }).tap();
  await expect(dialog).toBeHidden();
  const bag = header.getByRole("button", { name: /购物袋/ });
  await expect(bag).toHaveAccessibleName(/1/);
  await bag.tap();
  await expect(dialog).toContainText(title);
  const inc = dialog.getByRole("button", { name: "增加数量" });
  const dec = dialog.getByRole("button", { name: "减少数量" });
  const quantity = dialog.getByRole("toolbar");
  await expect(quantity).toHaveText("1");
  await inc.tap();
  await expect(quantity).toHaveText("2");
  await dec.tap();
  await expect(quantity).toHaveText("1");
  const checkout = dialog.locator('a[href$="/checkout"]');
  await reachable(checkout);
  await aligned(page);
  await page.screenshot({ animations: "disabled", scale: "css", path: info.outputPath("bag.png") });
  await checkout.tap();
  await expect(page).toHaveURL(/checkout/);
  const submit = page.locator("main button[type=submit]");
  await expect(submit).toBeEnabled();
  await aligned(page);
  await submit.tap();
  await expect(page).toHaveURL(/checkout/);
  await expect(page.locator("main input:invalid").first()).toBeVisible();
  await page.getByPlaceholder("收件人真实姓名").fill("手机端体验");
  await header.getByRole("combobox", { name: "计价币种" }).tap();
  await page.getByRole("option", { name: /USD/ }).tap();
  await expect(page.locator("main aside")).toContainText("US$");
  await expect(page.getByPlaceholder("收件人真实姓名")).toHaveValue("手机端体验");
  await bag.tap();
  await dialog.getByRole("button", { name: "移除", exact: true }).tap();
  await expect(checkout).toBeHidden();
  await dialog.getByRole("button", { name: "关闭购物袋" }).tap();
  await expect(submit).toHaveCount(0);
});

test("multilingual navigation, search and product details with reduced motion and long input", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [locale, regions] of [
    ["en", "Origins"],
    ["ko", "산지"],
    ["ja", "産地"],
    ["zh", "产区"],
  ] as const) {
    await page.goto(`/${locale}/shop`);
    await expect(cards(page)).toHaveCount(4);
    await aligned(page);
    await trigger(page).tap();
    const nav = menu(page);
    await expect(nav).toHaveCSS("transition-duration", "0s");
    await nav.getByRole("button", { name: regions }).tap();
    await expect(nav.locator('a[href$="origin=CU"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
    const search = page.getByRole("banner").getByRole("searchbox");
    await search.fill("A".repeat(101));
    await expect(search).toHaveValue("A".repeat(100));
    await search.fill("Cohiba");
    const result = page.getByRole("search").locator('a[href*="/products/"]').first();
    await expect(result).toBeVisible();
    await result.tap();
    await expect(page).toHaveURL(new RegExp(`/${locale}/products/`));
    await expect(page.locator("main")).toContainText("HK$");
    await aligned(page);
    await page.screenshot({
      animations: "disabled",
      scale: "css",
      path: info.outputPath(`product-${locale}.png`),
    });
  }
});

test("home carousel controls, mobile category links, catalog return position and order tracking", async ({
  page,
  browserName,
}, info) => {
  test.setTimeout(110000);
  await page.goto("/zh");
  await page.setViewportSize({ width: 375, height: 812 });
  const hero = page.locator("main .store-hero");
  await expect(hero).toBeVisible();
  const current = hero.locator('[aria-current="true"]');
  const first = await current.getAttribute("aria-label");
  const forward = hero.getByRole("button", { name: "Next slide" });
  await reachable(forward);
  await forward.tap();
  await expect(current).not.toHaveAttribute("aria-label", first ?? "");
  await hero.getByRole("button", { name: "Previous slide" }).tap();
  await expect(current).toHaveAttribute("aria-label", first ?? "");
  await aligned(page);
  await page.screenshot({
    animations: "disabled",
    scale: "css",
    path: info.outputPath("home.png"),
  });
  const shelves = page.locator("main .sku-grid");
  for (const grid of await shelves.all()) {
    expect(await grid.locator("article:visible").count()).toBeLessThanOrEqual(4);
  }
  const nav = menu(page);
  await trigger(page).tap();
  await nav.getByRole("button", { name: "产区" }).tap();
  await page.touchscreen.tap(160, 750);
  await expect(nav).toBeHidden();
  await trigger(page).tap();
  await nav.getByRole("button", { name: "品牌" }).tap();
  await nav.locator('a[href$="brand=COHIBA"]').tap();
  await expect(page).toHaveURL(/brand=COHIBA/);
  await expect(cards(page).first()).toBeVisible();
  await trigger(page).tap();
  await nav.getByRole("link", { name: "全部商品" }).tap();
  await expect(page).toHaveURL(/\/zh\/shop$/);
  const pager = page.getByRole("navigation", { name: "商品分页" });
  await expect(pager).toBeVisible();
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    const box = await cards(page).first().boundingBox();
    if (!box) throw new Error("Missing card");
    const y = Math.round(box.y + box.height / 2);
    // An OS-cancelled gesture must not page the grid or consume the next swipe.
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 295, y }],
    });
    await session.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(pager).toContainText("1 /");
    await expect(page).not.toHaveURL(/page=/);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 295, y }],
    });
    for (const x of [265, 220, 175, 125, 75]) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y }],
      });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
  } else {
    await pager.getByRole("button", { name: "下一页" }).tap();
  }
  await expect(page).toHaveURL(/page=2/);
  await expect(pager).toContainText("2 /");
  const second = await cards(page).locator("h3 a").allTextContents();
  await reachable(quick(page));
  await quick(page).tap();
  await page.getByRole("dialog").getByRole("link", { name: "查看详情" }).tap();
  await expect(page).toHaveURL(/\/products\//);
  await page
    .getByRole("button", { name: /^Zoom / })
    .first()
    .tap();
  await page.getByRole("button", { name: "Close lightbox" }).tap();
  await aligned(page);
  await page.goBack();
  await expect(pager).toContainText("2 /");
  await expect(cards(page).locator("h3 a")).toHaveText(second);
  await page.reload();
  await expect(pager).toContainText("2 /");
  await expect(cards(page).locator("h3 a")).toHaveText(second);
  if (browserName === "chromium") {
    // Horizontal paging must not consume normal scrolling or assistive zoom.
    const session = await page.context().newCDPSession(page);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    for (const y of [540, 515, 480, 435, 400, 390, 388]) {
      await session.send("Input.dispatchTouchEvent", {
        type: y === 540 ? "touchStart" : "touchMove",
        touchPoints: [{ x: 110, y }],
      });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    for (const radius of [55, 65, 75, 95, 110, 130, 150]) {
      await session.send("Input.dispatchTouchEvent", {
        type: radius === 55 ? "touchStart" : "touchMove",
        touchPoints: [
          { id: 1, x: 180 - radius, y: 340 },
          { id: 2, x: 180 + radius, y: 340 },
        ],
      });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBeGreaterThan(1);
    await expect(page).toHaveURL(/page=2/);
    await session.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
    await expect.poll(() => page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    await session.detach();
  }
  await trigger(page).tap();
  await nav.getByRole("link", { name: "订单追踪" }).tap();
  await expect(page).toHaveURL(/orders\/track/);
  await page.locator('main form button[type="submit"]').tap();
  await expect(page.locator("main form input:invalid").first()).toBeVisible();
  await aligned(page);
});

test("short and tall screen account, checkout and bag layouts survive rotation", async ({
  page,
}, info) => {
  test.setTimeout(100000);
  await page.goto("/zh/account?mode=register");
  await expect(page.getByRole("button", { name: "创建账户" })).toBeVisible();
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [414, 896],
  ] as const) {
    await page.setViewportSize({ width, height });
    await aligned(page);
  }
  await page.goto("/zh/shop?q=AF-DC-SDT-ROB-1");
  await cards(page).first().getByRole("button", { name: "加入购物袋" }).tap();
  const bag = page.getByRole("banner").getByRole("button", { name: /购物袋/ });
  await expect(bag).toHaveAccessibleName(/1/);
  await bag.tap();
  const dialog = page.getByRole("dialog");
  const checkout = dialog.locator('a[href$="/checkout"]');
  await expect(checkout).toBeVisible();
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [360, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await aligned(page);
    await checkout.scrollIntoViewIfNeeded();
    await reachable(checkout);
    if (width === 320)
      await page.screenshot({
        animations: "disabled",
        scale: "css",
        path: info.outputPath("bag-small.png"),
      });
  }
  await checkout.tap();
  await expect(page).toHaveURL(/checkout/);
  await expect(page.locator("main aside")).toContainText("HK$");
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [375, 667],
    [430, 932],
    [820, 1180],
  ] as const) {
    await page.setViewportSize({ width, height });
    await aligned(page);
    for (const amount of await page.locator("main aside dd").all()) {
      await expect(amount).toHaveCSS("white-space", width < 768 ? "nowrap" : "normal");
    }
    const pay = page.locator('main button[type="submit"]');
    await pay.scrollIntoViewIfNeeded();
    await reachable(pay);
    if (width === 320)
      await page.screenshot({
        animations: "disabled",
        scale: "css",
        path: info.outputPath("checkout-small.png"),
      });
  }
});

test("add-to-bag feedback leaves the header reachable and its own action opens the bag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/zh/shop?q=AF-DC-SDT-ROB-1");
  const bag = page.getByRole("banner").getByRole("button", { name: /购物袋/ });
  const notice = page.getByRole("button", { name: "查看购物袋", exact: true });
  const sheet = page.getByRole("dialog");
  for (const source of ["header", "notice"]) {
    await quick(page).tap();
    await sheet.getByRole("button", { name: "加入购物袋" }).tap();
    await expect(sheet).toBeHidden();
    await expect(notice).toBeInViewport({ ratio: 0.99 });
    await reachable(bag);
    await expect(notice).toBeVisible();
    await (source === "header" ? bag : notice).tap();
    await expect(sheet.getByRole("toolbar")).toHaveText(source === "header" ? "1" : "2");
    await expect(notice).toBeHidden();
    await sheet.getByRole("button", { name: "关闭购物袋" }).tap();
    await expect(sheet).toBeHidden();
  }
});
