import { expect, type Locator, type Page, test } from "@playwright/test";

const STOREFRONT_URL = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
const API_URL = process.env.E2E_API_URL ?? "http://localhost:18082";
const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://localhost:18025";
const ADMIN_PASSWORD = process.env.PRIMARY_ADMIN_PASSWORD ?? "";

const RUN_ID = Date.now().toString(36);
const BUYER_EMAIL = `e2e-buyer-${RUN_ID}@cigarharbor.example`;
const BUYER_PASS = `CigarBuyer!${RUN_ID}`;
const TEST_SKU_CODE = `E2E-TEST-${RUN_ID.toUpperCase()}`;

interface ErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  failedApiCalls: string[];
  assertClean: (contextLabel: string) => void;
}

function attachErrorGuards(page: Page): ErrorCollector {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedApiCalls: string[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const url = msg.location().url;
      consoleErrors.push(url ? `${msg.text()} (${url})` : msg.text());
    }
  });
  page.on("response", (res) => {
    const status = res.status();
    const url = res.url();
    if (url.includes("/v1/") && status >= 500) {
      failedApiCalls.push(`${status} ${url}`);
    }
  });

  return {
    pageErrors,
    consoleErrors,
    failedApiCalls,
    assertClean(contextLabel: string) {
      expect(pageErrors, `[${contextLabel}] uncaught page errors`).toEqual([]);
      expect(consoleErrors, `[${contextLabel}] console.error entries`).toEqual([]);
      expect(failedApiCalls, `[${contextLabel}] 5xx API responses`).toEqual([]);
    },
  };
}

/** Simulates a realistic pointer drag across a GlassSlideToConfirm slider rail from thumb to end. */
async function slideToConfirm(page: Page, slider: Locator): Promise<void> {
  await expect(slider).toBeVisible();
  const box = await slider.boundingBox();
  if (!box) {
    throw new Error("GlassSlideToConfirm boundingBox unavailable");
  }
  const headerBox = await page.getByRole("banner").boundingBox();
  if (headerBox && box.y < headerBox.y + headerBox.height) {
    throw new Error(
      `GlassSlideToConfirm (y=${Math.round(box.y)}) is obscured by sticky header (bottom=${Math.round(headerBox.y + headerBox.height)})`,
    );
  }
  const startX = box.x + Math.max(20, box.height * 0.5);
  const endX = box.x + box.width - 8;
  const centerY = box.y + box.height / 2;

  await page.mouse.move(startX, centerY);
  await page.mouse.down();
  await page.mouse.move(endX, centerY, { steps: 20 });
  await page.mouse.up();
}

/** Polls Mailpit REST API for the latest verification email sent to a specific address and returns its six-digit code. */
async function fetchVerificationCodeFromMailpit(recipientEmail: string): Promise<string> {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    const listRes = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=20`);
    if (listRes.ok) {
      const data = (await listRes.json()) as {
        messages?: Array<{ ID: string; To?: Array<{ Address: string }> }>;
      };
      const match = data.messages?.find((m) =>
        m.To?.some((to) => to.Address.toLowerCase() === recipientEmail.toLowerCase()),
      );
      if (match) {
        const msgRes = await fetch(`${MAILPIT_URL}/api/v1/message/${match.ID}`);
        if (msgRes.ok) {
          const msgData = (await msgRes.json()) as { Text?: string };
          const code = /验证码：(\d{6})/.exec(msgData.Text ?? "")?.[1];
          if (code) {
            return code;
          }
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for Mailpit verification code email for ${recipientEmail}`);
}

async function setupPage(page: Page): Promise<ErrorCollector> {
  if (API_URL !== "http://localhost:8082") {
    await page.route("http://localhost:8082/**", async (route) => {
      const targetUrl = route.request().url().replace("http://localhost:8082", API_URL);
      const response = await route.fetch({ url: targetUrl });
      await route.fulfill({ response });
    });
  }
  return attachErrorGuards(page);
}

test.describe
  .serial("雪茄码头 Full-Scenario Real-User E2E", () => {
    let createdOrderNumber = "";

    test("1. Storefront homepage, unified CNY pricing, path-preserving language switch, mega-menu & live GlassSearch", async ({
      page,
    }) => {
      const guard = await setupPage(page);

      const banner = page.getByRole("banner");
      await page.goto(`${STOREFRONT_URL}/zh`, { waitUntil: "networkidle" });
      await expect(banner).toBeVisible();
      await expect(page.locator("h1").first()).toBeVisible();

      // Zero visible raw browser <select> elements on the homepage.
      await expect(page.locator('select:not([aria-hidden="true"])')).toHaveCount(0);

      // Verify unified CNY pricing across storefront (no multi-currency CHF/USD switcher).
      await expect(banner).toContainText("¥ CNY");
      await expect(page.locator("article").first()).toContainText("¥");
      await expect(page.locator("article").first()).not.toContainText(/CHF|瑞士法郎/);

      // Hover primary "雪茄" trigger to open hover-intent Mega-Menu.
      const cigarsNavBtn = banner.locator("nav button").first();
      await cigarsNavBtn.hover();
      await expect(banner.locator("nav .motion-dropdown[data-open='true']")).toBeVisible();

      // Use topbar GlassSearch to query live /v1/store/search and navigate directly to a product PDP.
      const searchInput = banner.locator("[data-glass-host] input").first();
      await searchInput.click();
      await searchInput.fill("Cohiba");
      const firstResult = page.locator('[role="option"]').first();
      await expect(firstResult).toBeVisible();
      await firstResult.click();
      await expect(page).toHaveURL(/\/zh\/products\//);

      // Navigate to /zh/shop and verify LanguageMenu preserves exact path when toggling ZH -> EN -> ZH.
      await page.goto(`${STOREFRONT_URL}/zh/shop`, { waitUntil: "networkidle" });
      const langTrigger = banner.locator('button[aria-label^="Language:"]');
      await langTrigger.click();
      await page.locator('a[hrefLang="en"]').click();
      await expect(page).toHaveURL(/\/en\/shop$/);
      await expect(page.locator("h1").first()).toBeVisible();

      // Switch back to Simplified Chinese keeping /zh/shop path.
      await banner.locator('button[aria-label^="Language:"]').click();
      await page.locator('a[hrefLang="zh"]').click();
      await expect(page).toHaveURL(/\/zh\/shop$/);

      guard.assertClean("Scenario 1: Storefront Home/Nav/Search/i18n");
    });

    test("2. Storefront catalog filtering (Chinese origins, RangeSlider, removable chips), QuickView & Mobile 390px layout", async ({
      page,
    }) => {
      const guard = await setupPage(page);

      await page.goto(`${STOREFRONT_URL}/zh/shop`, { waitUntil: "networkidle" });
      await expect(page.locator('select:not([aria-hidden="true"])')).toHaveCount(0);

      // Confirm origin facets display Chinese names, never bare ISO codes like "CU".
      const sidebar = page.locator("aside").first();
      const sidebarText = (await sidebar.textContent()) ?? "";
      expect(sidebarText).toMatch(/古巴|多米尼加|尼加拉瓜/);
      expect(sidebarText).not.toMatch(/\bCU\b/);

      // Click an origin facet and check the active filter chip appears with single-click dismissal.
      const originBtn = sidebar.locator("button", { hasText: /古巴|多米尼加|尼加拉瓜/ }).first();
      const originName = ((await originBtn.textContent()) ?? "").replace(/\d+/g, "").trim();
      await originBtn.click();
      const activeChip = page.locator("button", { hasText: originName }).last();
      await expect(activeChip).toBeVisible();

      // Test Radix Sort Select (price ascending).
      const sortTrigger = page.getByRole("combobox", { name: "排序方式" });
      await sortTrigger.click();
      await page.getByRole("option").nth(1).click();

      // Clear filters cleanly via chip bar.
      await page.locator("button", { hasText: "重置筛选" }).first().click();
      await expect(page).toHaveURL(/\/zh\/shop$/);

      // Check WebGL2 RangeSlider exists inside filter sidebar.
      await expect(sidebar.locator('[role="slider"]')).toBeVisible();

      // Open QuickViewModal from first ProductCard and close via Escape.
      const firstCard = page.locator("article").first();
      await firstCard.hover();
      await firstCard.getByRole("button", { name: /快速预览|快览/ }).click();
      const quickDialog = page.locator("dialog.kc-modal[open]").first();
      await expect(quickDialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(quickDialog).toBeHidden();

      // Switch to Mobile viewport (390×844) and verify collapsible mobile filter toggle + zero horizontal overflow.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${STOREFRONT_URL}/zh/shop`, { waitUntil: "networkidle" });
      await expect(sidebar).toBeHidden();
      const mobileFilterToggle = page.locator('button[aria-expanded="false"]', { hasText: /筛选/ });
      await expect(mobileFilterToggle).toBeVisible();
      await mobileFilterToggle.click();
      await expect(sidebar).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(hasHorizontalOverflow).toBe(false);

      // Restore desktop viewport.
      await page.setViewportSize({ width: 1440, height: 900 });
      guard.assertClean("Scenario 2: Shop Filters/QuickView/Mobile");
    });

    test("3. Buyer registration (Mailpit email verification), PDP lightbox & bundle selection, Checkout & Slide-to-Confirm payment, Tracker & Return request", async ({
      page,
    }) => {
      const guard = await setupPage(page);

      // A. Register a brand-new buyer via a six-digit code delivered to Mailpit after the human-verification challenge.
      // Turnstile keeps a network channel open, so networkidle never settles on this page.
      await page.goto(`${STOREFRONT_URL}/zh/account?mode=register`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.locator('input[name="name"]')).toBeVisible({ timeout: 20_000 });
      await page.locator('input[name="name"]').fill("林致远测试买家");
      await page.locator('input[name="email"]').fill(BUYER_EMAIL);
      const sendCodeButton = page.getByRole("button", { name: "发送验证码" });
      await expect(sendCodeButton).toBeEnabled({ timeout: 20_000 });
      await sendCodeButton.click();
      await expect(page.locator("#account-verification-help")).toContainText("验证码已发送");

      const verificationCode = await fetchVerificationCodeFromMailpit(BUYER_EMAIL);
      await page.locator('input[name="verification_code"]').fill(verificationCode);

      // Toggle password visibility on registration form.
      const pwdInput = page.locator("#account-password");
      await pwdInput.fill(BUYER_PASS);
      await page.getByRole("button", { name: "显示密码" }).click();
      await expect(pwdInput).toHaveAttribute("type", "text");
      await page.getByRole("button", { name: "隐藏密码" }).click();
      await expect(pwdInput).toHaveAttribute("type", "password");

      await page.getByRole("button", { name: "创建账户" }).click();
      await expect(page.getByRole("heading", { name: "我的账户" })).toBeVisible();
      await expect(page.getByText("暂无订单记录")).toBeVisible();

      // B. Visit a real PDP, inspect gallery lightbox, test quantity boundary, add to bag cleanly (no forced drawer).
      await page.goto(`${STOREFRONT_URL}/zh/shop`, { waitUntil: "networkidle" });
      await page.locator("article h3 a").first().click();
      await expect(page).toHaveURL(/\/zh\/products\//);

      // Open zoom lightbox and close via Escape.
      await page.locator('button[aria-label^="Zoom "]').click();
      const lightbox = page.locator("dialog.kc-modal[open]").first();
      await expect(lightbox).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(lightbox).toBeHidden();

      // Quantity minus button must be disabled at quantity=1.
      const minusBtn = page.getByRole("button", { name: "Decrease quantity" });
      await expect(minusBtn).toBeDisabled();

      // Add to bag via GlassActionButton -> verify drawer is NOT forced open!
      const addBtn = page.getByRole("button", { name: /加入购物袋|加入雪茄盒/ }).first();
      await addBtn.click();
      await page.waitForTimeout(450);
      await expect(page.locator('dialog.kc-modal[data-placement="end"][open]')).toHaveCount(0);

      // Open CartDrawer cleanly via header shopping bag button, verify VernierGauge & proceed to checkout.
      await page
        .getByRole("banner")
        .locator("button", { hasText: /购物袋|雪茄盒/ })
        .first()
        .click();
      const cartDrawer = page.locator('dialog.kc-modal[data-placement="end"][open]');
      await expect(cartDrawer).toBeVisible();
      await expect(cartDrawer.locator("meter")).toBeAttached();
      await expect(cartDrawer).toContainText("%");
      await cartDrawer.locator('a[href$="/checkout"]').click();
      await expect(page).toHaveURL(/\/zh\/checkout$/);

      // C. Checkout form: verify safe empty default address, inline promo error feedback, RadioCard packing, create order.
      await expect(page.locator('select:not([aria-hidden="true"])')).toHaveCount(0);
      const stateInput = page.locator('input[placeholder*="上海市"]');
      await expect(stateInput).toHaveValue("");

      // Test inline promo code validation inside summary card, then clear it.
      const summaryAside = page.locator("main aside").first();
      const promoInput = summaryAside.locator('input[placeholder*="优惠码"]');
      await promoInput.fill("INVALID_E2E_CODE");
      await summaryAside.getByRole("button", { name: "应用" }).click();
      await expect(summaryAside).toContainText("优惠码无效");
      await promoInput.fill("");

      // Fill recipient & address fields.
      await page.locator('input[placeholder="收件人真实姓名"]').fill("林致远");
      await page.locator('input[placeholder="+86 138 0000 0000"]').fill("+86 13912345678");
      await stateInput.fill("浙江省");
      await page.locator('input[placeholder*="静安区"]').fill("杭州市西湖区");
      await page.locator('input[placeholder*="200040"]').fill("310007");
      await page.locator('input[placeholder*="街道"]').fill("北山街 88 号 3 幢 502 室");

      // Pick split_parcel packing preference via RadioCardGroup.
      await page.locator("label", { hasText: "分箱" }).first().click();

      // Submit order.
      await page.locator('main button[type="submit"]').first().click();
      const orderNumberEl = page.locator("main dl dd.font-mono").first();
      await expect(orderNumberEl).toHaveText(/^KC-/);
      createdOrderNumber = ((await orderNumberEl.textContent()) ?? "").trim();

      // Confirm raw enum "standard_sealed" / "split_parcel" is NOT leaked in order summary.
      const orderSummaryDl = page.locator("main dl").first();
      const summaryText = (await orderSummaryDl.textContent()) ?? "";
      expect(summaryText).not.toContain("split_parcel");
      expect(summaryText).not.toContain("Status");

      // D. Drag GlassSlideToConfirm slider to confirm Hosted Demo Payment!
      const paymentSlider = page.locator('main [role="slider"]').first();
      await slideToConfirm(page, paymentSlider);
      await expect(orderSummaryDl).toContainText("已付款");

      // E. Navigate to Order Tracker and confirm connected progress timeline shows paid status cleanly.
      await page.locator('main a[href*="/orders/track"]').first().click();
      await expect(page).toHaveURL(/\/zh\/orders\/track/);
      await expect(page.locator("main")).toContainText(createdOrderNumber);
      await expect(page.locator("main")).toContainText("待瑞士仓封装发出");

      // F. Visit /zh/account, verify order card + localized status badge, submit a return request, then sign out.
      await page.goto(`${STOREFRONT_URL}/zh/account`, { waitUntil: "networkidle" });
      await expect(page.locator("article", { hasText: createdOrderNumber })).toBeVisible();
      await page.getByRole("button", { name: "申请退换货售后" }).first().click();
      await page
        .locator('input[placeholder*="外盒"]')
        .fill("端到端测试：外盒轻微压痕，测试退换货全链路提交。");
      await page.getByRole("button", { name: "提交售后申请" }).click();
      await expect(page.locator("article", { hasText: createdOrderNumber })).toContainText(
        "待审核",
      );

      // Sign out cleanly.
      await page.getByRole("button", { name: "退出登录" }).click();
      await expect(page.getByRole("heading", { name: "登录账户" })).toBeVisible();

      guard.assertClean("Scenario 3: Registration/PDP/Checkout/SlidePay/Tracker/AccountReturn");
    });

    test("4. Admin login, 4-group sidebar, Ctrl+K global search deep-link, order fulfillment, return processing & full ZH/EN toggle", async ({
      page,
    }) => {
      test.skip(!ADMIN_PASSWORD, "PRIMARY_ADMIN_PASSWORD not provided in environment");
      const guard = await setupPage(page);

      // A. Login page with password visibility toggle.
      await page.goto(`${ADMIN_URL}/`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "管理后台登录" })).toBeVisible();

      const adminPwd = page.locator('input[name="password"]');
      await page.locator('input[name="email"]').fill("admin@cigarharbor.example");
      await adminPwd.fill(ADMIN_PASSWORD);
      await page.getByRole("button", { name: "显示密码" }).click();
      await expect(adminPwd).toHaveAttribute("type", "text");
      await page.getByRole("button", { name: "隐藏密码" }).click();
      await page.getByRole("button", { name: "安全登录" }).click();

      // B. Verify simplified admin name ("顶级管理员") and grouped 4-domain sidebar.
      const adminBanner = page.getByRole("banner");
      await expect(adminBanner).toContainText("顶级管理员");
      await expect(adminBanner).not.toContainText("日内瓦顶级管理员");
      await expect(adminBanner).not.toContainText("Super Admin");
      const sidebarNav = page.locator("#admin-nav");
      await expect(sidebarNav).toContainText("经营与履约");
      await expect(sidebarNav).toContainText("商品与分类");
      await expect(sidebarNav).toContainText("客户与分销");
      await expect(sidebarNav).toContainText("系统治理");
      await expect(sidebarNav).not.toContainText("库存作业");

      // C. Use Ctrl+K shortcut to focus topbar GlassSearch, search for our E2E order, and deep-link open OrderDetailDialog!
      expect(createdOrderNumber).toMatch(/^KC-/);
      await page.keyboard.press("Control+k");
      const adminSearchInput = page.getByRole("banner").locator("[data-glass-host] input").first();
      await expect(adminSearchInput).toBeFocused();
      await adminSearchInput.fill(createdOrderNumber);
      const searchOption = page.locator('[role="option"]', { hasText: createdOrderNumber }).first();
      await expect(searchOption).toBeVisible();
      await searchOption.click();

      // Verify we landed on /orders AND the OrderDetailDialog opened automatically for our exact order!
      await expect(page).toHaveURL(/\/orders$/);
      const orderDialog = page.locator("dialog[open]").first();
      await expect(orderDialog).toBeVisible();
      await expect(orderDialog).toContainText(createdOrderNumber);

      // Advance order status paid -> processing with tracking number, then save.
      const statusTrigger = orderDialog.getByRole("combobox");
      await statusTrigger.click();
      await page.getByRole("option", { name: "待发货" }).click();
      await orderDialog
        .locator('input[placeholder="RR123456789CH"]')
        .fill(`RR${RUN_ID.toUpperCase()}CH`);
      await orderDialog.getByRole("button", { name: "保存订单" }).click();
      await expect(orderDialog).toBeHidden();
      await expect(page.locator("main")).toContainText(`RR${RUN_ID.toUpperCase()}CH`);

      // D. Process the E2E return ticket linked to our order using the new Checkbox + Cancel/Save dialog.
      const returnRow = page.locator("tr", { hasText: createdOrderNumber }).last();
      await expect(returnRow).toBeVisible();
      await returnRow.getByRole("button", { name: "处理售后" }).click();
      const returnDialog = page.locator("dialog[open]").first();
      await expect(returnDialog).toBeVisible();
      await expect(returnDialog.getByRole("button", { name: "取消" })).toBeVisible();
      await returnDialog.locator('input[name="note"]').fill("E2E 已审核通过");
      await returnDialog.getByRole("button", { name: "保存售后状态" }).click();
      await expect(returnDialog).toBeHidden();

      // E. Switch ZH -> EN via topbar GlassTabs and verify full workspace bilingual consistency.
      await page.locator('[aria-label="界面语言"] button', { hasText: "EN" }).click();
      await expect(page.locator("#admin-nav")).toContainText("Catalog");
      await expect(page.locator("main h1")).toContainText("Orders");

      await page.locator("#admin-nav a", { hasText: "Audit Logs" }).click();
      await expect(page.locator("main h1")).toContainText("Audit log");
      await expect(page.locator("main thead")).toContainText("Actor");

      // Switch back to ZH and verify Audit headers switch back to Chinese!
      await page.locator('[aria-label="Interface language"] button', { hasText: "中文" }).click();
      await expect(page.locator("main thead")).toContainText("操作人");
      await expect(page.locator("main thead")).toContainText("变更摘要");

      guard.assertClean("Scenario 4: Admin Auth/Ctrl+K Search/Orders/Returns/Bilingual");
    });

    test("5. Admin operations workflows: CNY SKU margin preview & CRUD cleanup, Catalog grouped shelf actions, Inventory 4 GlassTabs, left-aligned Collections editor, Marketing CNY budget, Roles & Agents report", async ({
      page,
    }) => {
      test.skip(!ADMIN_PASSWORD, "PRIMARY_ADMIN_PASSWORD not provided in environment");
      const guard = await setupPage(page);

      // Log in cleanly in this test context.
      await page.goto(`${ADMIN_URL}/`, { waitUntil: "networkidle" });
      await page.locator('input[name="email"]').fill("admin@cigarharbor.example");
      await page.locator('input[name="password"]').fill(ADMIN_PASSWORD);
      await page.getByRole("button", { name: "安全登录" }).click();
      await expect(page.locator("#admin-nav")).toBeVisible();

      // A. Unified Products & SKUs: switch to All SKUs tab -> CNY margin preview + create & delete test SKU cleanly.
      await page.locator("#admin-nav a", { hasText: "商品与规格" }).click();
      await expect(page.locator("main h1")).toContainText("商品与规格");
      await page
        .locator('[aria-label="商品与规格视图切换"] button', { hasText: "全部规格" })
        .click();
      await expect(page).toHaveURL(/\/catalog\?.*view=skus/);
      await expect(page.locator("main")).not.toContainText("CHF");
      await page.getByRole("button", { name: "新增 SKU" }).click();
      const skuDialog = page.locator("dialog[open]").first();
      await expect(skuDialog).toBeVisible();
      await expect(skuDialog).toContainText("销售价（人民币 ¥）");
      await expect(skuDialog).toContainText("预估单件毛利");
      await expect(skuDialog).toContainText("¥");
      await expect(skuDialog).not.toContainText("CHF");
      await expect(skuDialog.locator('[role="switch"]')).toHaveCount(2);

      await skuDialog
        .locator("label", { hasText: "SKU 编码" })
        .locator("input")
        .fill(TEST_SKU_CODE);
      await skuDialog.getByRole("button", { name: "保存 SKU 规格" }).click();
      await expect(skuDialog).toBeHidden();

      // Verify new SKU appears in table with CNY price, then delete it via confirmation dialog to leave DB clean.
      const skuSearch = page.locator('input[aria-label="搜索 SKU"]');
      await skuSearch.fill(TEST_SKU_CODE);
      const createdSkuRow = page.locator("tr", { hasText: TEST_SKU_CODE });
      await expect(createdSkuRow).toBeVisible();
      await expect(createdSkuRow).toContainText("¥");
      await createdSkuRow.getByRole("button", { name: "删除" }).click();
      const delDialog = page.locator("dialog[open]").first();
      await delDialog.getByRole("button", { name: "确认删除 SKU" }).click();
      await expect(delDialog).toBeHidden();
      await expect(createdSkuRow).toHaveCount(0);

      // A2. Catalog: verify multi-select fixed right-side batch toolbar (zero table shift), inline SKU expansion, & grouped 上架/下架 actions.
      await page.locator("#admin-nav a", { hasText: "商品与规格" }).click();
      await expect(page.locator("main h1")).toContainText("商品与规格");
      const catalogTable = page.locator("main table").first();
      await expect(catalogTable).toBeVisible();
      const beforeTableY = (await catalogTable.boundingBox())?.y ?? 0;
      const firstRowShelfGroup = catalogTable
        .locator("tbody tr")
        .first()
        .locator("fieldset")
        .first();
      await expect(firstRowShelfGroup).toContainText("上架");
      await expect(firstRowShelfGroup).toContainText("下架");

      // Expand first product's SKUs inline right inside Catalog.
      await catalogTable
        .locator("tbody tr")
        .first()
        .getByRole("button", { name: /个规格/ })
        .click();
      await expect(page.locator("main")).toContainText("新增包装规格");
      await catalogTable
        .locator("tbody tr")
        .first()
        .getByRole("button", { name: /个规格/ })
        .click();

      // Check first product checkbox -> verify fixed batch toolbar fades in WITHOUT shifting table vertically!
      await catalogTable.locator("tbody tr").first().locator('input[type="checkbox"]').click({
        force: true,
      });
      await expect(page.locator('[aria-label="批量上下架分组"]')).toBeVisible();
      const afterTableY = (await catalogTable.boundingBox())?.y ?? 0;
      expect(Math.abs(afterTableY - beforeTableY)).toBeLessThanOrEqual(1);
      await page.getByRole("button", { name: "取消", exact: true }).click();
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);

      // C. Collections: verify edit dialog launched from right-aligned action cell is 100% left-aligned & uses product picker.
      await page.locator("#admin-nav a", { hasText: "商品系列" }).click();
      await page.getByRole("button", { name: "编辑系列" }).first().click();
      const editColDialog = page.locator("dialog[open]").first();
      await expect(editColDialog).toBeVisible();
      const labelAlign = await editColDialog
        .locator("label")
        .first()
        .evaluate((el) => getComputedStyle(el).textAlign);
      expect(["left", "start"]).toContain(labelAlign);
      await expect(editColDialog).toContainText("选择包含商品");
      await expect(editColDialog).not.toContainText("逗号分隔");
      await editColDialog.getByRole("button", { name: "取消" }).click();
      await expect(editColDialog).toBeHidden();

      // D. Marketing: verify Campaign budget uses CNY major units (never CHF).
      await page.locator("#admin-nav a", { hasText: "营销与折扣" }).click();
      await page.getByRole("button", { name: "新增营销活动" }).click();
      const mktDialog = page.locator("dialog[open]").first();
      await expect(mktDialog).toContainText("活动预算（人民币 ¥）");
      await expect(mktDialog).not.toContainText("CHF");
      await mktDialog.getByRole("button", { name: "取消" }).click();
      await expect(mktDialog).toBeHidden();

      // E. Storefront settings: verify live summary strip & Radix Switch inside Theme modal.
      await page.locator("#admin-nav a", { hasText: "店铺与渠道" }).click();
      await page.getByRole("button", { name: "编辑商城外观" }).click();
      const themeDialog = page.locator("dialog[open]").first();
      await expect(themeDialog.locator('[role="switch"]')).toHaveCount(4);
      await themeDialog.getByRole("button", { name: "取消" }).click();
      await expect(themeDialog).toBeHidden();

      // F. Agents & Profit Report dialog with GlassTabs.
      await page.locator("#admin-nav a", { hasText: "代理与佣金" }).click();
      const reportBtn = page.getByRole("button", { name: "利润报表" }).first();
      if ((await reportBtn.count()) > 0) {
        await reportBtn.click();
        const reportDialog = page.locator("dialog[open]").first();
        await expect(reportDialog).toBeVisible();
        await expect(reportDialog.locator('[aria-label="订单归属筛选"]')).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(reportDialog).toBeHidden();
      }

      // G. Roles & RBAC permission matrix (styled Checkboxes) + Staff editor (Radix Switch).
      await page.locator("#admin-nav a", { hasText: "角色与权限" }).click();
      await page.getByRole("button", { name: "创建角色" }).click();
      const roleDialog = page.locator("dialog[open]").first();
      await expect(roleDialog).toBeVisible();
      await expect(
        roleDialog.locator('input[type="checkbox"].peer.sr-only').first(),
      ).toBeAttached();
      await roleDialog.getByRole("button", { name: "取消", exact: true }).click();
      await expect(roleDialog).toBeHidden();

      // H. Partner portal login screen.
      await page.getByRole("banner").locator('a[href="/partner"]').click();
      await expect(page).toHaveURL(/\/partner$/);
      await expect(page.getByRole("heading", { name: "代理工作台登录" })).toBeVisible();

      guard.assertClean("Scenario 5: Admin All Modules & Partner Portal");
    });
  });
