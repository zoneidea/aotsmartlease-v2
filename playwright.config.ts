import { defineConfig } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const serverCommand = process.env.PLAYWRIGHT_SERVER_COMMAND ?? "npm run dev";

export default defineConfig({
  testDir: "./tests",
  workers: process.env.CI ? 1 : undefined,
  use: {
    baseURL,
    browserName: "chromium",
    channel: "msedge",
    headless: true,
  },
  webServer: {
    command: serverCommand,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
