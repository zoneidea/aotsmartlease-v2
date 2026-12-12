import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 1 });
await page.goto("http://localhost:3000");
await page.getByText("Floor Plan Editor").first().waitFor();
mkdirSync("artifacts", { recursive: true });
await page.screenshot({ path: "artifacts/editor-preview.png", fullPage: true });
await browser.close();
