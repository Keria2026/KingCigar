import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { requireLocalStack } from "./manual-gateway";
import { apiURL } from "./order-fixture";

async function listen(server: Server, port = 0) {
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Expected a local TCP address");
  return address.port;
}

// Only the extra Next instance uses this read-only fault fixture. Requests
// from the regular storefront and other test workers are unaffected.
test("catalog outage keeps a known-good sitemap and distinguishes 404, empty, timeout and recovery", async ({
  request,
  page,
}) => {
  test.setTimeout(70_000);
  page.setDefaultTimeout(12_000);
  requireLocalStack();
  const cwd = process.env.GLASS_TEST_ROOT ?? process.cwd();
  test.skip(!existsSync(join(cwd, ".next", "BUILD_ID")), "Requires a production storefront build");
  const dir = await mkdtemp(join(tmpdir(), "cw-sitemap-"));
  let down = false;
  let timeout = false;
  let productError = false;
  const fixture = createServer(async (req, res) => {
    const path = req.url ?? "/";
    if (!path.startsWith("/v1/") || req.method !== "GET") {
      res.writeHead(404).end();
      return;
    }
    if (timeout && path.startsWith("/v1/products/")) return;
    if (down || (productError && path.startsWith("/v1/products"))) {
      res
        .writeHead(503, { "Content-Type": "application/json" })
        .end('{"detail":"Catalog unavailable","status":503}');
      return;
    }
    try {
      const upstream = await fetch(apiURL + path);
      res.writeHead(upstream.status, {
        "Content-Type": upstream.headers.get("content-type") ?? "application/json",
      });
      res.end(await upstream.text());
    } catch {
      res.writeHead(502).end();
    }
  });
  const target = await listen(fixture);
  const reserved = createServer();
  const port = await listen(reserved, Number(process.env.E2E_OUTAGE_PORT ?? 0));
  await new Promise<void>((resolve) => reserved.close(() => resolve()));
  const shop = `http://127.0.0.1:${port}`;
  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      cwd,
      env: {
        ...process.env,
        INTERNAL_API_BASE_URL: `http://127.0.0.1:${target}`,
        SITEMAP_CACHE_DIR: dir,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: "ignore",
    },
  );
  const item = `${shop}/zh/products/oliva-serie-v-melanio-no-4`;
  try {
    await expect
      .poll(
        async () => {
          const response = await request
            .get(`${shop}/robots.txt`, { timeout: 1500 })
            .catch(() => null);
          return response?.status();
        },
        { timeout: 20000 },
      )
      .toBe(200);
    down = true;
    const cold = await request.get(`${shop}/sitemap.xml`);
    expect(cold.status()).toBe(503);
    expect(cold.headers()["retry-after"]).toBeTruthy();
    down = false;
    const warm = await request.get(`${shop}/sitemap.xml`);
    expect(warm.status()).toBe(200);
    const xml = await warm.text();
    expect(xml).toContain("/zh/products/oliva-serie-v-melanio-no-4</loc>");
    expect((await request.get(item)).status()).toBe(200);
    const missing = await request.get(`${shop}/zh/products/no-such-sku-qa`);
    expect(missing.status()).toBe(404);
    const empty = await request.get(`${shop}/zh/shop?q=empty-99-absent`);
    expect(empty.status()).toBe(200);
    expect(await empty.text()).toContain("未找到符合当前筛选条件的雪茄");
    down = true;
    const offline = await page.goto(item);
    expect(offline?.status()).toBe(503);
    expect(offline?.headers()["retry-after"]).toBeTruthy();
    await expect(page.getByText("商品服务暂时不可用")).toBeVisible();
    const fallback = await request.get(`${shop}/sitemap.xml`);
    expect(fallback.status()).toBe(200);
    expect(fallback.headers()["x-sitemap-source"]).toBe("stale");
    expect(await fallback.text()).toBe(xml);
    expect((await request.get(`${shop}/zh/shop`)).status()).toBe(503);
    down = false;
    await page.getByRole("link", { name: "重新加载" }).click();
    await expect(
      page.getByRole("button", { name: "加入购物袋", exact: true }).first(),
    ).toBeVisible();
    await page.waitForLoadState("load");
    productError = true;
    const partial = await request.get(`${shop}/zh/shop`);
    expect(partial.status()).toBeGreaterThanOrEqual(500);
    expect(await partial.text()).not.toContain("未找到符合当前筛选条件的雪茄");
    expect(await (await request.get(`${shop}/sitemap.xml`)).text()).toBe(xml);
    productError = false;
    timeout = true;
    const response = await page.reload({ timeout: 17_000 });
    expect(response?.status()).toBeGreaterThanOrEqual(500);
    const retry = page.getByRole("alert").getByRole("button", { name: "重新加载" });
    await expect(retry).toBeVisible();
    timeout = false;
    await retry.click();
    await expect(
      page.getByRole("button", { name: "加入购物袋", exact: true }).first(),
    ).toBeVisible();
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const done = once(child, "exit");
      child.kill("SIGTERM");
      const stop = setTimeout(() => child.kill("SIGKILL"), 3000);
      await done;
      clearTimeout(stop);
    }
    fixture.close();
    fixture.closeAllConnections();
    await rm(dir, { recursive: true, force: true });
  }
});
