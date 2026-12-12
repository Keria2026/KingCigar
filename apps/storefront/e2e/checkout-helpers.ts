import { expect, type Locator, type Page } from "@playwright/test";

const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://localhost:18025";

/** Simulates a realistic pointer drag across a GlassSlideToConfirm slider rail from thumb to end. */
export async function slideToConfirm(page: Page, slider: Locator): Promise<void> {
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

  const target = await slider.evaluate(
    (rail, point) => {
      const hit = document.elementFromPoint(point.x, point.y);
      if (rail.contains(hit)) return "slider";
      if (hit?.closest("[data-glass-toast]")) return "toast";
      return hit?.getAttribute("role") ?? hit?.tagName ?? "outside viewport";
    },
    { x: startX, y: centerY },
  );
  expect(target, "The initial drag must reach the slider thumb").toBe("slider");
  await page.mouse.move(startX, centerY);
  await page.mouse.down();
  await page.mouse.move(endX, centerY, { steps: 20 });
  await page.mouse.up();
}

/** Polls Mailpit REST API for the latest verification email sent to a specific address and returns its six-digit code. */
export async function fetchVerificationCodeFromMailpit(recipientEmail: string): Promise<string> {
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
