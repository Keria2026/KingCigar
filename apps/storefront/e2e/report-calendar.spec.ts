import { expect, test } from "@playwright/test";

const adminUrl = process.env.E2E_ADMIN_URL ?? "http://localhost:15175";

test("report month and year menus cross December and select a leap day", async ({ page }) => {
  const password = process.env.PRIMARY_ADMIN_PASSWORD ?? "";
  test.skip(!password, "Requires the local test administrator");
  await page.goto(`${adminUrl}/reports`);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  const picker = page.getByRole("button", { name: /选择报表日期/ });
  const popup = page.getByRole("dialog", { name: "选择报表日期" });
  await picker.click();
  const year = popup.getByRole("combobox", { name: "年份" });
  const month = popup.getByRole("combobox", { name: "月份" });
  const todayYear = Number(await year.inputValue());
  const leap = Array.from({ length: 9 }, (_, i) => todayYear - i - 1).find(
    (y) => new Date(Date.UTC(y, 1, 29)).getUTCDate() === 29,
  );
  if (!leap) throw new Error("No leap year in the selectable range");
  await year.selectOption(String(leap - 1));
  await month.selectOption("12");
  await popup.getByRole("button", { name: "下个月" }).click();
  await expect(year).toHaveValue(String(leap));
  await expect(month).toHaveValue("1");
  await month.selectOption("2");
  const date = `${leap}-02-29`;
  const leapDay = popup.locator(`td[data-value="${date}"]`);
  await leapDay.click();
  await expect(popup).toBeHidden();
  const range = page.locator(".report-range");
  await expect(range).toContainText(`${date} — ${date}`);
  await page.getByRole("button", { name: "下一期" }).click();
  await expect(range).toContainText(`${leap}-03-01 — ${leap}-03-01`);
  await page.getByRole("button", { name: "上一期" }).click();
  await expect(range).toContainText(`${date} — ${date}`);
});

test("report calendar selects whole reporting periods and restores keyboard focus on mobile", async ({
  page,
}) => {
  const password = process.env.PRIMARY_ADMIN_PASSWORD ?? "";
  test.skip(!password, "Requires the local test administrator");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${adminUrl}/reports`);
  await page.getByLabel("邮箱地址").fill("admin@cigarharbor.example");
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "安全登录" }).click();
  const picker = page.getByRole("button", { name: /选择报表日期/ });
  const popup = page.getByRole("dialog", { name: "选择报表日期" });
  const reportedRange = page.locator(".report-range");
  await expect(reportedRange).toBeVisible();
  await expect(page.getByRole("button", { name: "下一期" })).toBeDisabled();

  await picker.click();
  await popup.getByRole("button", { name: "上个月" }).click();
  const day = popup.locator('td[data-value$="-12"]:not([data-outside])');
  const date = await day.getAttribute("data-value");
  if (!date) throw new Error("The selected calendar day must have a date");
  await day.focus();
  await day.press("Enter");
  await expect(reportedRange).toContainText(`${date} — ${date}`);

  await page.getByRole("radio", { name: "周报" }).click();
  await picker.click();
  const selected = popup.locator("td[data-in-period]");
  await expect(selected).toHaveCount(7);
  const monday = await selected.first().getAttribute("data-value");
  const sunday = await selected.last().getAttribute("data-value");
  await expect(reportedRange).toContainText(`${monday} — ${sunday}`);
  await expect(popup).toBeInViewport({ ratio: 1 });
  await popup.getByRole("button", { name: "本周", exact: true }).click();
  await expect(popup).toBeHidden();
  await expect(page.getByRole("button", { name: "下一期" })).toBeDisabled();

  await page.getByRole("radio", { name: "月报" }).click();
  await picker.click();
  await popup.getByRole("button", { name: "上一年" }).click();
  await popup.getByRole("button", { name: "2月", exact: true }).click();
  await expect(reportedRange).toContainText(/-02-01 — .*?-02-2[89]/);
  await picker.focus();
  await picker.press("Enter");
  await expect(popup).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  // Reopen from the trigger while the previous sheet is leaving.
  await picker.press("Enter");
  await expect(popup).toHaveCSS("opacity", "1");
  await expect(picker).toHaveAttribute("aria-expanded", "true");
  await popup.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.locator(".period-popover")).toHaveCount(0, { timeout: 500 });

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 740, height: 360 });
  await page.getByRole("radio", { name: "日报" }).click();
  await picker.click();
  await expect(popup).toBeInViewport({ ratio: 1 });
  await expect(popup).toHaveCSS("transition-duration", "0s");
  await popup.getByRole("button", { name: "昨天", exact: true }).click();
  await expect(popup).toBeHidden();
});
