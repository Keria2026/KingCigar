import { expect, type Page, test } from "@playwright/test";
import { fetchVerificationCodeFromMailpit, slideToConfirm } from "./checkout-helpers";

const STOREFRONT_URL = process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002";
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";
const API_URL = process.env.E2E_API_URL ?? "http://localhost:18082";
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

    test("1. Storefront homepage, default HKD pricing, path-preserving language switch, brand menu & SKU search", async ({
      page,
    }) => {
      const guard = await setupPage(page);

      const banner = page.getByRole("banner");
      await page.goto(`${STOREFRONT_URL}/zh`, { waitUntil: "networkidle" });
      await expect(banner).toBeVisible();
      await expect(page.locator("h1").first()).toBeVisible();

      // Zero visible raw browser <select> elements on the homepage.
      await expect(page.locator('select:not([aria-hidden="true"])')).toHaveCount(0);

      // New visitors see prices in HKD.
      await expect(banner.getByRole("combobox", { name: "计价币种" })).toContainText("HKD");
      await expect(page.locator("article").first()).toContainText("HK$");
      await expect(page.locator("article").first()).not.toContainText(/CHF|瑞士法郎/);

      // Browse the alphabetical brand directory.
      const cigarsNavBtn = banner.locator("nav button").first();
      await cigarsNavBtn.hover();
      await expect(banner.locator("nav .motion-dropdown[data-open='true']")).toBeVisible();

      // Open a matching SKU directly from the live search suggestions.
      const searchInput = banner.getByRole("searchbox");
      await searchInput.click();
      await searchInput.fill("Cohiba");
      const firstResult = banner.getByRole("search").locator('a[href*="/products/"]').first();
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

      const sidebar = page.locator("aside").first();
      const origins = sidebar.getByRole("group", { name: "产地", exact: true });
      await origins.getByRole("button", { name: /古巴/ }).click();
      await expect(page).toHaveURL(/origin=CU/);
      await expect(origins.getByRole("button", { name: /古巴/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await origins.getByRole("button", { name: /尼加拉瓜/ }).click();
      await expect(page).toHaveURL(/origin=NI/);
      await page.getByRole("region", { name: "选择品牌" }).getByRole("button").first().click();
      await expect(page).toHaveURL(/brand=/);
      await expect(page).toHaveURL(/origin=NI/);
      await expect(page.locator("article").first()).toBeVisible();
      await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "尼加拉瓜" })
        .click();
      await expect(page).toHaveURL(/shop\?origin=NI$/);

      // Selecting a price order updates the SKU search URL.
      const sortTrigger = page.getByRole("combobox", { name: "排序方式" });
      await sortTrigger.click();
      await page.getByRole("option", { name: "按价格由低到高" }).click();
      await expect(page).toHaveURL(/sort=price_asc/);

      // Clear filters cleanly via chip bar.
      await page.locator("button", { hasText: "重置筛选" }).first().click();
      await expect(page).toHaveURL(/\/zh\/shop$/);

      const budget = sidebar.getByRole("slider", { name: "预算上限" });
      await expect(budget).toBeVisible();
      await budget.focus();
      await budget.press("Home");
      await expect(page.locator("article")).toHaveCount(0);
      await budget.press("End");
      await expect(page.locator("article").first()).toBeVisible();
      await expect(sidebar).not.toContainText("劲道等级");

      // Open QuickViewModal from first ProductCard and close via Escape.
      const firstCard = page.locator("article").first();
      await firstCard.hover();
      await firstCard.getByRole("button", { name: /快速预览|快览/ }).click();
      const quickDialog = page.locator("dialog.kc-modal[open]").first();
      await expect(quickDialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(quickDialog).toBeHidden();

      // Switch to Mobile viewport (390×844) and verify mobile filter drawer + zero horizontal overflow.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${STOREFRONT_URL}/zh/shop`, { waitUntil: "networkidle" });
      await expect(sidebar).toBeHidden();
      const mobileFilterToggle = page.locator('button[aria-expanded="false"]', { hasText: /筛选/ });
      await expect(mobileFilterToggle).toBeVisible();
      await mobileFilterToggle.click();
      const filters = page.getByRole("dialog", { name: "条件筛选" });
      await expect(filters).toBeVisible();
      await filters
        .getByRole("group", { name: "产地", exact: true })
        .getByRole("button", { name: /古巴/ })
        .click();
      await expect(page).toHaveURL(/origin=CU/);
      await filters.getByRole("button", { name: /查看 .*款精选商品/ }).click();
      await expect(filters).toBeHidden();
      await expect(mobileFilterToggle).toBeFocused();

      const bagButton = page
        .getByRole("banner")
        .getByRole("button", { name: /购物袋/ })
        .first();
      await bagButton.click();
      const drawer = page.getByRole("dialog", { name: /购物袋/ });
      await expect(drawer).toBeVisible();
      await expect
        .poll(() => drawer.evaluate((el) => Math.round(el.getBoundingClientRect().right)))
        .toBe(
          await page.evaluate(() =>
            Math.round(document.documentElement.getBoundingClientRect().right),
          ),
        );
      await expect(drawer).toHaveCSS("opacity", "1");
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(bagButton).toBeFocused();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(hasHorizontalOverflow).toBe(false);

      const mobileSearch = page.getByRole("banner").getByRole("searchbox");
      await mobileSearch.fill("AF-DC-SDT-ROB-1");
      const sku = page
        .getByRole("search")
        .getByRole("link")
        .filter({ hasText: "AF-DC-SDT-ROB-1" })
        .first();
      await expect(sku).toBeVisible();
      await mobileSearch.press("ArrowDown");
      await expect(sku).toBeFocused();
      await sku.press("Enter");
      await expect(page).toHaveURL(/\/zh\/products\//);

      // Restore desktop viewport.
      await page.setViewportSize({ width: 1440, height: 900 });
      guard.assertClean("Scenario 2: Shop Filters/QuickView/Mobile");
    });

    test("checkout accepts input after a keydown without a key", async ({ page }) => {
      const guard = await setupPage(page);
      await page.goto(`${STOREFRONT_URL}/zh/products/oliva-serie-v-melanio-no-4`);
      await page
        .getByRole("button", { name: /加入购物袋/ })
        .first()
        .click();
      await page
        .getByRole("banner")
        .getByRole("button", { name: /购物袋/ })
        .click();
      await page.getByRole("dialog").locator('a[href$="/checkout"]').click();

      const recipient = page.getByRole("textbox", { name: /收件人姓名/ });
      await recipient.focus();
      const unhandled = await recipient.evaluate((input) =>
        input.dispatchEvent(new Event("keydown", { bubbles: true, cancelable: true })),
      );
      expect(unhandled).toBe(true);
      await recipient.pressSequentially("Lee");
      await expect(recipient).toHaveValue("Lee");
      await recipient.press("Tab");
      await expect(page.getByRole("textbox", { name: /手机号码/ })).toBeFocused();
      guard.assertClean("Checkout keyboard events");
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
      const minusBtn = page.getByRole("button", { name: "减少数量" });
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
      await expect(sidebarNav).toContainText("营销与分销");
      await expect(sidebarNav).toContainText("系统治理");
      await expect(sidebarNav).not.toContainText("库存作业");

      // C. Use Ctrl+K shortcut to focus topbar GlassSearch, search for our E2E order, and deep-link open OrderDetailDialog!
      expect(createdOrderNumber).toMatch(/^KC-/);
      await page.keyboard.press("Control+k");
      const adminSearchInput = page.getByRole("banner").locator("[data-glass-host] input").first();
      await expect(adminSearchInput).toBeFocused();
      await expect(adminSearchInput).toHaveCSS("outline-style", "none");
      await expect(page.locator(".admin-global-search [data-glass-host]").first()).toHaveCSS(
        "outline-style",
        "solid",
      );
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

    test("5. Admin operations workflows: brand SKU creation, independent storefront listing and deletion, brand origin and tags, discount codes, Roles & Agents report", async ({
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

      const governance = page
        .locator("#admin-nav > div")
        .filter({ has: page.getByText("系统治理", { exact: true }) });
      await expect(governance.getByRole("link", { name: "客户管理" })).toHaveAttribute(
        "href",
        "/customers",
      );
      await page.locator("#admin-nav a", { hasText: "品牌管理" }).click();
      await expect(page.locator("main h1")).toContainText("品牌管理");
      const brandName = `E2E-${RUN_ID}`;
      await page.getByRole("button", { name: "新增品牌" }).click();
      const brandDialog = page.getByRole("dialog");
      await brandDialog.getByLabel("英文名").fill(brandName);
      await brandDialog.getByRole("button", { name: "创建品牌" }).click();
      await expect(brandDialog.getByLabel("中文名")).toBeFocused();
      await brandDialog.getByLabel("中文名").fill("测试品牌");
      await brandDialog.getByLabel("品牌产地").fill("古巴");
      await brandDialog.getByLabel(/用逗号分隔/).fill("手工，限量、手工");
      await brandDialog.getByRole("button", { name: "创建品牌" }).click();
      await expect(brandDialog).toBeHidden();
      const brandRow = page.getByRole("row").filter({ hasText: brandName });
      await brandRow.getByRole("button", { name: "编辑品牌" }).click();
      await expect(brandDialog.getByLabel("中文名")).toHaveValue("测试品牌");
      await expect(brandDialog.getByLabel("英文名")).toHaveValue(brandName);
      await expect(brandDialog.getByLabel(/用逗号分隔/)).toHaveValue("手工, 限量");
      await brandDialog.getByLabel(/用逗号分隔/).fill("珍藏");
      await brandDialog.getByRole("button", { name: "保存" }).click();
      await expect(brandDialog).toBeHidden();
      await expect(brandRow).toContainText("珍藏");
      await brandRow.getByRole("link", { name: "查看 SKU" }).click();
      await expect(page.getByRole("heading", { name: "SKU 管理" })).toBeVisible();
      await expect(page.locator("main")).not.toContainText("CHF");
      await page.getByRole("button", { name: "新增 SKU" }).click();
      const skuDialog = page.locator("dialog[open]").first();
      await expect(skuDialog).toBeVisible();
      await expect(skuDialog.getByLabel(/条形码|包装编码|重量|克重|Weight/i)).toHaveCount(0);
      await expect(skuDialog).toContainText("销售价（港币 HK$）");
      await expect(skuDialog.getByRole("combobox", { name: "品牌", exact: true })).toContainText(
        brandName,
      );
      await expect(skuDialog).toContainText("品牌产地 · 古巴");
      await skuDialog.getByLabel("SKU 展示名称").fill(TEST_SKU_CODE);
      await skuDialog.getByLabel(/销售价/).fill("235.50");
      await expect(skuDialog).toContainText("预估单件毛利");
      await expect(skuDialog).toContainText("HK$");
      await expect(skuDialog).not.toContainText("CHF");
      await expect(skuDialog.locator('[role="switch"]')).toHaveCount(1);

      await skuDialog
        .locator("label", { hasText: "SKU 编码" })
        .locator("input")
        .fill(TEST_SKU_CODE);
      await skuDialog.getByLabel("可售库存").fill("4");
      await skuDialog.getByText("进阶信息（选填）", { exact: true }).click();
      await skuDialog.getByLabel("制造商", { exact: true }).fill("测试制造商");
      await skuDialog.getByLabel("茄衣", { exact: true }).fill("康涅狄格");
      await skuDialog.getByLabel("直径（毫米）", { exact: true }).fill("17.1");
      await skuDialog.getByLabel("产区／风土", { exact: true }).fill("测试庄园");
      await skuDialog.getByRole("button", { name: "保存 SKU 规格" }).click();
      await expect(skuDialog).toBeHidden();

      // Verify new SKU appears in table with HKD price, then delete it via confirmation dialog to leave DB clean.
      const skuSearch = page.locator('input[aria-label="搜索 SKU"]');
      await skuSearch.fill(TEST_SKU_CODE);
      const createdSkuRow = page.locator("tr", { hasText: TEST_SKU_CODE });
      await expect(createdSkuRow).toBeVisible();
      await expect(createdSkuRow).toContainText("HK$");
      await createdSkuRow.getByRole("button", { name: /编辑/ }).click();
      await skuDialog.getByText("进阶信息（选填）", { exact: true }).click();
      await expect(skuDialog.getByLabel("制造商", { exact: true })).toHaveValue("测试制造商");
      await expect(skuDialog.getByLabel("直径（毫米）", { exact: true })).toHaveValue("17.1");
      await skuDialog.getByLabel("制造商", { exact: true }).fill("");
      await skuDialog.getByLabel("环径", { exact: true }).fill("43");
      await skuDialog.getByRole("button", { name: "保存 SKU 规格" }).click();
      await expect(skuDialog).toBeHidden();
      const buyer = await page.context().newPage();
      await setupPage(buyer);
      await buyer.goto(`${STOREFRONT_URL}/zh/shop?origin=CU&q=${TEST_SKU_CODE}`);
      await expect(buyer.getByRole("button", { name: "测试品牌 1" }).first()).toBeVisible();
      const listing = buyer
        .locator('a[href*="/products/"]')
        .filter({ hasText: TEST_SKU_CODE })
        .first();
      await listing.click();
      await expect(buyer.getByRole("heading", { name: TEST_SKU_CODE, exact: true })).toBeVisible();
      await expect(buyer.locator("main")).toContainText("235.50");
      await expect(buyer.getByRole("row", { name: /直径.*17.1 mm/ })).toBeVisible();
      await expect(buyer.getByRole("row", { name: /茄衣.*康涅狄格/ })).toBeVisible();
      await expect(buyer.getByRole("row", { name: /产区／风土.*测试庄园/ })).toBeVisible();
      await expect(buyer.getByRole("row", { name: /环径.*43/ })).toBeVisible();
      await expect(buyer.getByRole("rowheader", { name: "制造商", exact: true })).toHaveCount(0);
      await buyer.locator("button[data-glass-host]").filter({ hasText: "加入购物袋" }).click();
      await buyer
        .getByRole("banner")
        .getByRole("button", { name: /购物袋/ })
        .click();
      const bag = buyer.locator('dialog.kc-modal[data-placement="end"][open]');
      await expect(bag).toContainText(TEST_SKU_CODE);
      await expect(bag).toContainText("235.50");
      await bag.getByRole("button", { name: "移除" }).click();
      await expect(bag).not.toContainText(TEST_SKU_CODE);
      await buyer.close();
      await createdSkuRow.getByRole("button", { name: "删除" }).click();
      const delDialog = page.locator("dialog[open]").first();
      await delDialog.getByRole("button", { name: "确认删除 SKU" }).click();
      await expect(delDialog).toBeHidden();
      await expect(createdSkuRow).toHaveCount(0);

      // D. Coupon management is available without the campaigns workspace.
      await page.locator("#admin-nav a", { hasText: "优惠码" }).click();
      await expect(page.getByRole("heading", { name: "优惠码", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "新增营销活动" })).toHaveCount(0);
      await page.getByRole("button", { name: "新增优惠码" }).click();
      const discountDialog = page.locator("dialog[open]").first();
      await expect(discountDialog).toContainText("最低消费门槛（港币 HK$）");
      await discountDialog.getByRole("button", { name: "取消" }).click();
      await expect(discountDialog).toBeHidden();

      // E. Open the live homepage editor and inspect the shared header controls.
      await page.locator('#admin-nav a[href="/storefront"]').click();
      await expect(page.getByText("真实商城预览已连接")).toBeVisible();
      await page.getByRole("button", { name: "页眉与主题" }).click();
      await page.getByRole("button", { name: "模块设置", exact: true }).click();
      const settings = page.getByRole("dialog", { name: "模块设置" });
      await expect(settings.getByLabel("中文公告")).toBeVisible();
      await settings.getByRole("button", { name: "关闭弹窗", exact: true }).click();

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
