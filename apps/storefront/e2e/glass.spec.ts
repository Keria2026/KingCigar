import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("shared controls support keyboard, motion preferences, and accessible disclosure", async ({
  page,
}) => {
  test.setTimeout(100000);
  page.setDefaultTimeout(9000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const script = execFileSync(
    "bun",
    ["build", "./e2e/fixtures/glass.tsx", "--target=browser", "--production"],
    {
      cwd: process.env.GLASS_TEST_ROOT ?? process.cwd(),
      encoding: "utf8",
      maxBuffer: 25_000_000,
    },
  );
  await page.setViewportSize({ width: 580, height: 780 });
  await page.goto("/robots.txt");
  await page.setContent(
    '<!doctype html><html lang="en"><head><style>.pointer-events-none{pointer-events:none}.relative{position:relative}.absolute{position:absolute}</style></head><body></body></html>',
  );
  await page.addScriptTag({ type: "module", content: script });
  const region = page.getByPlaceholder("Region");
  await region.fill("Shanghai");
  await page.getByRole("button", { name: "Clear region" }).click();
  await expect(region).toHaveValue("");
  await page.getByRole("button", { name: "Check region" }).click();
  await expect(region).toBeFocused();
  await expect(page.locator("input:invalid").first()).toBeVisible();
  await region.fill("Geneva");
  const gift = page.getByRole("checkbox");
  await gift.press("Space");
  await expect(gift).toBeChecked();
  const fast = page.getByRole("switch");
  await fast.click();
  await expect(fast).toBeChecked();
  const slider = page.getByRole("slider");
  await slider.press("End");
  await slider.press("ArrowRight");
  await expect(page.getByTestId("summary")).toHaveText("5 gift fast");
  await slider.press("Home");
  await expect(page.getByTestId("summary")).toHaveText("1 gift fast");
  for (const layout of ["pills", "tiles"]) {
    if (layout === "tiles") await page.getByText("Switch layout").click();
    const shipping = page.getByRole("button", { name: "Shipping" });
    await shipping.click();
    await expect(shipping).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Shipping policy")).toBeVisible();
    if (layout === "pills") {
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByText("Refunds policy")).toBeVisible();
      await page.getByRole("button", { name: "Previous", exact: true }).click();
      await expect(shipping).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("button", { name: "Close", exact: true }).click();
    } else await shipping.press("Enter");
    await expect(shipping).toHaveAttribute("aria-expanded", "false");
  }
  const next = page.getByText("Continue");
  const overlays = page.locator("body > canvas[data-sweep-band]");

  for (const i of [1, 2, 3]) {
    await next.click();
    await expect(page.getByTestId("step")).toHaveText(new RegExp(`^${i} (instant|animated)$`));
    await expect(overlays).toHaveCount(0, { timeout: 15000 });
    await expect(next).not.toHaveAttribute("inert");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await next.click();
  await expect(page.getByTestId("step")).toHaveText("4 instant");
  expect(errors).toEqual([]);
});
