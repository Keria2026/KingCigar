import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const SYSTEM_CHROME = "/usr/bin/google-chrome";
const webkit = process.env.E2E_WEBKIT === "1";
const firefox = process.env.E2E_FIREFOX === "1";
const useSystemChrome = !webkit && !firefox && existsSync(SYSTEM_CHROME);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 12_000,
  },
  reporter: [["list"]],
  use: {
    browserName: webkit ? "webkit" : firefox ? "firefox" : "chromium",
    baseURL: process.env.E2E_STOREFRONT_URL ?? "http://localhost:13002",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(useSystemChrome
      ? {
          launchOptions: {
            executablePath: SYSTEM_CHROME,
            args: ["--no-sandbox", "--disable-gpu"],
          },
        }
      : {}),
  },
});
