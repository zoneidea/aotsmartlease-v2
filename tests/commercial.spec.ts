import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { blankFloorDocument, seedBlock } from "../src/lib/seed";

test("serves directory and analytics mocks and validates local lease changes", async ({ request }) => {
  const root = "/api/mock/commercial";
  const [tenants, analytics, floor] = await Promise.all([
    request.get(`${root}/tenants`), request.get(`${root}/reports`), request.get("/api/mock/floor-plans/terminal-2/floor-1"),
  ]);
  expect(tenants.ok() && analytics.ok() && floor.ok()).toBeTruthy();
  const directory = await tenants.json();
  const report = await analytics.json();
  expect(directory.rows).toHaveLength(10);
  expect(directory.photos.retail.url).toBe("/demo-shops/airport-retail.jpg");
  expect(directory.rows).toContainEqual(expect.objectContaining({
    tenant: expect.objectContaining({ spaceCode: "R04" }),
    photoId: "retail",
    billing: expect.objectContaining({ latestInvoice: { number: "DEMO-INV-2026-11-001", status: "Settled" } }),
  }));
  expect(report).toMatchObject({ demo: true, total: 14 });
  expect(report.expiry.map((entry: { window: number }) => entry.window)).toEqual([30, 60, 90]);
  expect(report.expiryBands.map(({ from, to }: { from: number; to: number }) => [from, to])).toEqual([[0, 30], [31, 60], [61, 90]]);
  expect(report.expiryBands.reduce((total: number, band: { count: number }) => total + band.count, 0)).toBe(report.expiry[2].count);
  expect(report.trend).toHaveLength(12);
  expect(report.trendTargetThb).toBe(3_600_000);
  expect(report.spaces).toContainEqual(expect.objectContaining({ spaceCode: "R04", tenant: expect.objectContaining({ minGuaranteeRate: 1450 }) }));
  const plan = await floor.json();
  const workspace = { plans: [plan], tenants: directory.rows.map((row: { tenant: unknown }) => row.tenant), expiryDays: 90 };
  const tenant = { ...directory.rows[0].tenant, id: "test-api-lease", spaceCode: "K5", contractNumber: "TEST-K5", contractStatus: "Pending" };
  const response = await request.post(`${root}/tenant-change`, { data: { workspace, change: { action: "save", tenant } } });
  expect(await response.json()).toMatchObject({ demo: true, statusChange: { spaceCode: "K5", status: "On Process" } });
  const unchanged = await request.get(`${root}/tenants`);
  expect((await unchanged.json()).rows).toHaveLength(10);
});

test("keeps the shared header and menu visible while scrolling commercial pages", async ({ page }) => {
  for (const url of ["/tenants", "/reports"]) {
    await page.setViewportSize({ width: 390, height: 720 });
    await page.goto(url);
    const chrome = page.locator(".app-chrome");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(chrome.locator(".brand-bar")).toHaveCSS("background-color", "rgb(3, 169, 244)");
    await expect(nav.getByRole("link", { name: "Admin" })).toBeInViewport();
    if (url === "/reports") {
      const chart = page.getByRole("group", { name: "Monthly sample revenue" });
      await expect(chart.getByTestId("revenue-target")).toBeAttached();
      await expect(chart.locator(".chart-bar")).toHaveCount(7);
      await page.getByLabel("Select reporting period").selectOption("q1");
      await expect(chart.locator(".chart-bar")).toHaveCount(3);
    } else await expect(page.getByText("Tenant data ready")).toBeAttached();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(10);
    await expect(chrome).toHaveCSS("position", "sticky");
    await expect.poll(async () => (await chrome.boundingBox())?.y).toBe(0);
    await expect(nav.getByRole("link", { name: "Admin" })).toBeInViewport();
  }
});

test("loads sample storefronts and lease details from the directory mock", async ({ page }) => {
  await page.goto("/tenants");
  const inspector = page.getByRole("complementary", { name: "Selected lease" });
  const retail = inspector.getByRole("img", { name: /airport duty-free storefronts/ });
  await expect.poll(() => retail.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(inspector.getByText("DEMO-INV-2026-11-001")).toBeVisible();
  await page.getByRole("button", { name: "F09", exact: true }).click();
  await expect(inspector.getByRole("img", { name: /airport café storefront/ })).toHaveAttribute("src", /\/demo-shops\/airport-cafe\.jpg$/);
  await inspector.getByRole("link", { name: "View on Plan" }).click();
  await expect(page.getByRole("heading", { name: "Quick Bites" })).toBeVisible();
});

test("keeps floor-specific contracts and protects CSV text cells", async ({ page }) => {
  const plan = blankFloorDocument("Terminal 2", "Floor 2");
  plan.blocks = [seedBlock("R04", "Floor 2 Retail", "Retail", "Vacant", "rectangle", 100, 100, 150, 100, "#9fe2b9")];
  plan.blocks[0].spaceCode = "F2-R04";
  await page.addInitScript(doc => {
    localStorage.setItem("dmk-floorplan-document-v1:terminal-2:floor-2", JSON.stringify(doc));
  }, plan);
  await page.goto("/floor-plan?building=Terminal+2&floor=Floor+2");
  await expect(page.getByRole("heading", { name: "Floor 2 Retail" })).toBeVisible();
  await page.getByRole("link", { name: "Full Detail", exact: true }).click();
  const issue = page.getByRole("button", { name: "Issue Contract", exact: true });
  await issue.click();
  const form = page.getByRole("dialog", { name: "Issue demo contract" });
  await form.getByLabel("Tenant name").fill("Floor 2 Operator");
  await form.getByLabel("Shop name").fill("Floor 2 Shop");
  await form.getByLabel("Contract number").fill("DMK-FLOOR2-R04");
  await form.getByLabel("Start date").fill("2027-01-01");
  await form.getByLabel("End date").fill("2027-12-31");
  await form.getByLabel("Area (sqm)").fill("20");
  await form.getByRole("button", { name: "Issue demo contract" }).click();
  await expect(page.getByRole("heading", { name: "Floor 2 Shop" })).toBeVisible();
  await page.goto("/floor-plan/r04");
  await expect(page.getByRole("heading", { name: "Travel Retail" })).toBeVisible();
  await page.goto("/tenants");
  await expect(page.getByText("Tenant data ready")).toBeAttached();
  const floorFilter = page.getByLabel("Filter by floor");
  await expect(floorFilter).toHaveValue("");
  await floorFilter.selectOption("Floor 2");
  await expect(page.getByRole("heading", { name: "Floor 2 Shop" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Travel Retail/ })).toHaveCount(0);
  await expect(page.getByText("1 lease record", { exact: true })).toBeVisible();
  const directoryDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Directory" }).click();
  const directoryCsv = await readFile((await (await directoryDownload).path())!, "utf8");
  expect(directoryCsv).toContain("Floor 2 Shop");
  expect(directoryCsv).not.toContain("Travel Retail");
  const terminalFilter = page.getByLabel("Filter by terminal");
  await terminalFilter.selectOption("Terminal 1");
  await expect(floorFilter).toHaveValue("");
  await expect(floorFilter.getByRole("option")).toHaveCount(1);
  await terminalFilter.selectOption("Terminal 2");
  await page.getByRole("button", { name: "Edit Info" }).click();
  const edit = page.getByRole("dialog", { name: "Edit tenant" });
  await edit.getByLabel("Shop name").fill('=1+1');
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "=1+1", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Report & Analytics" }).click();
  await expect(page.getByRole("heading", { name: "Occupancy by status" })).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const csv = await readFile((await (await downloading).path())!, "utf8");
  expect(csv).toContain(`"'=1+1"`);
  expect(csv).not.toContain("Floor 2 Shop");
  await page.goto("/floor-plan/r04?building=Terminal+2&floor=Floor+2");
  await expect(page.getByRole("heading", { name: "Floor 2 Shop" })).toBeVisible();
});

test("navigates between commercial pages and keeps demo labels", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Tenants" }).click();
  await expect(page).toHaveURL(/\/tenants$/);
  await expect(page.getByRole("heading", { name: "Tenant directory" })).toBeVisible();
  await expect(page.getByText("DEMO DATA").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Report & Analytics" }).click();
  await expect(page.getByRole("heading", { name: "Occupancy by status" })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Admin" }).click();
  await expect(page.getByRole("heading", { name: "Commercial settings" })).toBeVisible();
});

test("adds a tenant to a vacant space and reflects it in reports and floor plan", async ({ page }) => {
  await page.goto("/tenants");
  await expect(page.getByText("Tenant data ready")).toBeAttached();
  await page.getByRole("button", { name: "New Lease Contract" }).click();
  const dialog = page.getByRole("dialog", { name: "Add tenant" });
  await dialog.getByLabel("Space ID").selectOption("K5");
  await dialog.getByLabel("Contract status").selectOption("Active");
  await dialog.getByLabel("Tenant name").fill("Test Operator");
  await dialog.getByLabel("Shop name").fill("Test Shop");
  await dialog.getByLabel("Rental rate (฿/sqm)").fill("500");
  await dialog.getByLabel("Area (sqm)").fill("40");
  await dialog.getByRole("button", { name: "Add tenant" }).click();
  await expect(page.getByRole("heading", { name: "Test Shop" })).toBeVisible();
  await page.reload();
  await page.getByRole("row", { name: /K5 Test Shop Test Operator/ }).click();
  await expect(page.getByRole("heading", { name: "Test Shop" })).toBeVisible();
  await page.getByRole("link", { name: "Report & Analytics" }).click();
  await expect(page.getByText("10 occupied · 3 vacant")).toBeVisible();
  await page.getByRole("link", { name: "Floor Plan Editor" }).click();
  await expect(page.getByText("14 spaces")).toBeVisible();
  await expect(page.getByLabel("Status")).toHaveValue("Occupied");
});

test("persists admin settings and demo users", async ({ page }) => {
  await page.goto("/admin");
  await page.getByText("Commercial settings", { exact: true }).click();
  await page.getByLabel("Default rental rate ฿ per sqm").fill("850");
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByRole("button", { name: "Add user" }).click();
  const dialog = page.getByRole("dialog", { name: "Add demo user" });
  await dialog.getByLabel("Name").fill("Test Reviewer");
  await dialog.getByLabel("Email").fill("reviewer@example.test");
  await dialog.getByRole("button", { name: "Save user" }).click();
  await page.getByRole("button", { name: "Disable Test Reviewer" }).click();
  await page.reload();
  await page.getByText("Commercial settings", { exact: true }).click();
  await expect(page.getByLabel("Default rental rate ฿ per sqm")).toHaveValue("850");
  await expect(page.getByRole("row", { name: /Test Reviewer/ })).toContainText("Disabled");
  await page.getByRole("button", { name: /System Audit Log/ }).click();
  await expect(page.getByText("Disabled user", { exact: true })).toBeVisible();
});

test("uploads, persists, and removes a tenant logo", async ({ page }) => {
  await page.goto("/tenants");
  await expect(page.getByText("Tenant data ready")).toBeAttached();
  await page.getByRole("button", { name: "Edit Info" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit tenant" });
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16; canvas.height = 16;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0b65a7"; context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await dialog.getByLabel("Shop logo").setInputFiles({ name: "shop-logo.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(dialog.getByRole("img", { name: "Travel Retail logo" })).toBeVisible();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.locator(".tenant-detail").getByRole("img", { name: "Travel Retail logo" })).toBeVisible();
  await page.getByRole("button", { name: "Edit Info" }).click();
  await page.getByRole("dialog", { name: "Edit tenant" }).getByRole("button", { name: "Remove logo" }).click();
  await page.getByRole("dialog", { name: "Edit tenant" }).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog", { name: "Edit tenant" })).toBeHidden();
  await page.reload();
  await expect(page.getByText("Tenant data ready")).toBeAttached();
  await expect(page.locator(".tenant-detail").getByRole("img", { name: "Travel Retail logo" })).toHaveCount(0);
});
