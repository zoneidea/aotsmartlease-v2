import { expect, test } from "@playwright/test";
import { lineageFixture } from "../src/lib/spaceLineageMock";

test("keeps the desktop viewer in the viewport and supports wheel zoom, drag, and fit", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.goto("/floor-plan");
  const menu = page.getByRole("navigation", { name: "Main navigation" });
  for (const name of ["Floor Plan", "Floor Plan Editor", "Tenants", "Report & Analytics", "Admin"]) {
    await expect(menu.getByRole("link", { name, exact: true })).toBeInViewport();
  }
  const map = page.locator("svg.floor-map");
  const box = await map.boundingBox();
  if (!box) throw new Error("Floor plan map is unavailable");
  const zoom = page.getByLabel("Zoom level");
  const camera = page.getByTestId("floor-plan-camera");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -600);
  await expect(zoom).not.toHaveText("100%");
  const before = await camera.getAttribute("transform");
  const selected = page.getByRole("heading", { name: "Travel Retail" });
  await expect(selected).toBeVisible();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 85, box.y + box.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await expect(camera).not.toHaveAttribute("transform", before!);
  await expect(selected).toBeVisible();
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await expect(zoom).toHaveText("100%");
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
});

test("keeps left blocks in front of right blocks where their raised faces overlap", async ({ page }) => {
  await page.goto("/floor-plan");
  const left = page.getByRole("button", { name: /^K10 ·/ });
  await expect(left).toBeVisible();
  const camera = page.getByTestId("floor-plan-camera");
  const hitSpace = (x: number) => camera.evaluate((element, worldX) => {
    const screen = new DOMPoint(worldX, 1710).matrixTransform((element as unknown as SVGGraphicsElement).getScreenCTM()!);
    return document.elementFromPoint(screen.x, screen.y)?.closest(".floor-map-tile")?.getAttribute("aria-label");
  }, x);
  await expect.poll(() => hitSpace(3777)).toMatch(/^K10 ·/);
  await expect.poll(() => hitSpace(3854)).toMatch(/^K12 ·/);
});

test("locates a selected space and switches the viewer location without changing the saved plan", async ({ page }) => {
  await page.goto("/floor-plan");
  const map = page.getByRole("region", { name: "Floor plan map" });
  const footer = page.locator("footer");
  const space = page.getByRole("combobox", { name: "Find a space" });
  await expect(space).toHaveValue("r04");
  await expect(map.locator(".floor-map-heading .floor-expiry")).toHaveCount(0);
  expect((await footer.boundingBox())!.height).toBeLessThanOrEqual(32);
  const initial = await page.evaluate(() => localStorage.getItem("dmk-floorplan-document-v1"));

  await space.selectOption("k31");
  await expect(page.getByRole("heading", { name: "Service Desk" })).toBeVisible();
  await expect(map.getByRole("button", { name: /^K31 ·/ })).toHaveAttribute("aria-pressed", "true");
  await expect(map.getByLabel("Zoom level")).not.toHaveText("100%");
  await map.getByRole("button", { name: "Fit", exact: true }).click();
  await expect(map.getByLabel("Zoom level")).toHaveText("100%");
  await map.getByRole("button", { name: "Locate", exact: true }).click();
  await expect(map.getByLabel("Zoom level")).not.toHaveText("100%");

  const building = page.getByRole("combobox", { name: "Building", exact: true });
  const floor = page.getByRole("combobox", { name: "Floor", exact: true });
  await floor.selectOption("Floor 2");
  await expect(map.getByRole("heading", { name: "Terminal 2 · Floor 2" })).toBeVisible();
  await expect(map.getByText("No spaces have been added to this floor yet.")).toBeVisible();
  await building.selectOption("Terminal 1");
  await floor.selectOption("Floor 1");
  await expect(map.getByRole("heading", { name: "Terminal 1 · Floor 1" })).toBeVisible();
  await building.selectOption("Terminal 2");
  await expect(map.getByRole("heading", { name: "Terminal 2 · Floor 1" })).toBeVisible();
  await expect(space).toBeEnabled();
  await expect(map.getByLabel("Zoom level")).toHaveText("100%");
  expect(await page.evaluate(() => localStorage.getItem("dmk-floorplan-document-v1"))).toBe(initial);
});

test("renders all four space tabs and the sample storefront from the mock API", async ({ page, request }) => {
  const response = await request.get("/api/mock/floor-plan/spaces");
  expect(response.ok()).toBe(true);
  const data = await response.json();
  expect(data).toMatchObject({ schemaVersion: 1, demo: true, currency: "THB" });
  expect(data.spaces.find((space: { spaceId: string }) => space.spaceId === "r04").utility.systems).toHaveLength(3);
  await page.goto("/floor-plan");
  const photo = page.getByRole("img", { name: "Example photograph of airport duty-free storefronts" });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const tabs = page.getByRole("tablist", { name: "Space information" });
  await expect(tabs.getByRole("tab", { name: "Detail" })).toHaveAttribute("aria-selected", "true");
  await tabs.getByRole("tab", { name: "Revenue" }).click();
  await expect(page.getByRole("tabpanel", { name: "Revenue" }).getByText("Monthly Revenue · Demo")).toBeVisible();
  await tabs.getByRole("tab", { name: "Revenue" }).press("ArrowRight");
  await expect(page.getByRole("tabpanel", { name: "Utility" }).getByText(/EL-R04/)).toBeVisible();
  await tabs.getByRole("tab", { name: "History" }).click();
  const history = page.getByRole("tabpanel", { name: "History" });
  await expect(history.getByText("Terminal Retail Co.")).toBeVisible();
  await history.getByRole("link", { name: "Open Full History" }).click();
  await expect(page).toHaveURL(/\/floor-plan\/r04#history$/);
  await expect(page.getByText("Terminal Retail Co.")).toBeVisible();
});

test.describe("phone gestures", () => {
  test.use({ viewport: { width: 390, height: 820 }, isMobile: true, hasTouch: true });
  test("pinches and drags the plan and keeps the menu available", async ({ page, context }) => {
    await page.goto("/floor-plan");
    await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Admin" })).toBeInViewport();
    const map = page.locator("svg.floor-map");
    const box = await map.boundingBox();
    if (!box) throw new Error("Floor plan map is unavailable");
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x - 25, y, id: 1 }, { x: x + 25, y, id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 85, y, id: 1 }, { x: x + 85, y, id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.getByLabel("Zoom level")).toHaveText(/^[23]\d{2}%$/);
    const camera = page.getByTestId("floor-plan-camera");
    const before = await camera.getAttribute("transform");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 62, y, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(camera).not.toHaveAttribute("transform", before!);
    await page.getByRole("button", { name: "Details", exact: true }).tap();
    await expect(page.getByRole("tab", { name: "Revenue" })).toBeVisible();
    await page.getByRole("button", { name: "Map", exact: true }).tap();
    await expect(page.getByLabel("Zoom level")).toHaveText(/^[23]\d{2}%$/);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
  });
});

test("inspects read-only spaces and issues and reopens a local demo contract", async ({ page }) => {
  await page.goto("/floor-plan");
  await expect(page.getByRole("heading", { name: "Floor Plan Viewer" })).toBeVisible();
  await expect(page.getByText("DEMO DATA").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Split space" })).toHaveCount(0);
  const retail = page.getByRole("button", { name: /^R04 ·/ });
  await expect(retail).toHaveAttribute("transform", "translate(456 1528) rotate(0)");
  const base = retail.locator(".floor-map-footprint");
  const roof = retail.locator(".floor-map-face");
  expect(await roof.getAttribute("d")).toBe(await base.getAttribute("d"));
  expect((await roof.boundingBox())!.y).toBeLessThan((await base.boundingBox())!.y);
  await expect(retail.locator(".floor-map-wall")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^K5 ·/ })).toBeVisible();
  await page.getByRole("button", { name: /^K5 ·/ }).click();
  await expect(page.getByRole("heading", { name: "Commercial Kiosk" })).toBeVisible();
  await page.getByRole("link", { name: "Full Detail" }).click();
  await expect(page).toHaveURL(/\/floor-plan\/k5$/);
  await expect(page.getByRole("heading", { name: "Full Space Detail · K5" })).toBeVisible();
  const before = await page.evaluate(() => localStorage.getItem("dmk-floorplan-document-v1"));

  await page.getByRole("button", { name: "Issue Contract", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Issue demo contract" });
  await form.getByLabel("Tenant name").fill("Example Operator");
  await form.getByLabel("Shop name").fill("Example Kiosk");
  await form.getByLabel("Contract number").fill("DMK-DEMO-K5");
  await form.getByLabel("Start date").fill("2026-12-15");
  await form.getByLabel("End date").fill("2027-12-14");
  await form.getByLabel("Area (sqm)").fill("20");
  await form.getByRole("button", { name: "Issue demo contract" }).click();
  await expect(page.getByRole("button", { name: "View Contract" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("dmk-floorplan-document-v1"))).toBe(before);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Example Kiosk" })).toBeVisible();
  await page.getByRole("button", { name: "View Contract" }).click();
  const record = page.getByRole("dialog", { name: "Demo lease record" });
  await expect(record.getByText("DMK-DEMO-K5")).toBeVisible();
  await expect(record.getByRole("button", { name: "Print / Save PDF" })).toBeVisible();
  await record.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Back to Floor Plan" }).click();
  await expect(page.getByRole("heading", { name: "Example Kiosk" })).toBeVisible();
  await expect(page.getByRole("button", { name: /K5 · Example Kiosk · On Process/ })).toBeVisible();
});

test("merges different shapes, keeps the original lease, and restores both space IDs", async ({ page }) => {
  await page.addInitScript(({ plan, contracts }) => {
    const key = "dmk-floorplan-document-v1:terminal-2:floor-1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(plan));
    if (!localStorage.getItem("dmk-tenants-v1")) localStorage.setItem("dmk-tenants-v1", JSON.stringify(contracts.map(record => ({
      id: record.id, spaceCode: record.spaceCode, tenantName: record.tenantName, shopName: record.tenantName, contractNumber: record.contractNumber,
      contractStatus: "Expired", startDate: record.startDate, endDate: record.endDate, rentalRate: 1200, areaSqm: 10, contact: "", remark: "",
    }))));
  }, lineageFixture("before"));
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Find a space" });
  await picker.selectOption("a-101");
  await page.getByRole("button", { name: "Merge spaces" }).click();
  const merge = page.getByRole("dialog", { name: "Merge spaces" });
  await merge.getByRole("checkbox", { name: /^B-102 / }).check();
  await merge.getByLabel("Reason").fill("Combine kiosk and adjacent display");
  await merge.getByRole("button", { name: "Apply merge" }).click();
  await expect(page.getByRole("option", { name: /^N01 ·/ })).toHaveCount(1);
  await page.getByRole("link", { name: "Report & Analytics" }).click();
  await page.getByRole("searchbox", { name: "Search contract space ID" }).fill("A-101");
  const row = page.getByRole("row", { name: /DEMO-LEASE-A101/ });
  await expect(row).toContainText("N01");
  await expect(row).toContainText("Combine kiosk and adjacent display");
  await row.getByRole("link", { name: "A-101" }).click();
  await expect(page.getByText("Space ID at signing: A-101 · Current Space ID: N01")).toBeVisible();

  await page.getByRole("link", { name: "Floor Plan Editor" }).click();
  await picker.selectOption({ label: "N01 · Sample kiosk" });
  await page.getByRole("button", { name: "Split space" }).click();
  const split = page.getByRole("dialog", { name: "Split space" });
  await expect(split.getByRole("radio", { name: /Restore original spaces/ })).toBeChecked();
  await split.getByLabel("Reason").fill("Restore original boundaries");
  await split.getByRole("button", { name: "Apply split" }).click();
  await expect(page.getByRole("option", { name: /^A-101 ·/ })).toHaveCount(1);
  await expect(page.getByRole("option", { name: /^B-102 ·/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect(page.getByRole("option", { name: /^N01 ·/ })).toHaveCount(1);
  await page.getByRole("button", { name: "Redo", exact: true }).first().click();
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("status")).toContainText("Saved locally");
  await page.reload();
  await expect(page.getByRole("option", { name: /^B-102 ·/ })).toHaveCount(1);
  await page.getByRole("link", { name: "Report & Analytics" }).click();
  await expect(page.locator("#contract-history").getByRole("row", { name: /DEMO-LEASE-A101/ }).getByRole("cell").nth(2)).toHaveText("A-101");
  await page.getByRole("link", { name: "Tenants", exact: true }).click();
  await page.getByRole("button", { name: "Remove tenant" }).click();
  await expect(page.getByRole("status")).toContainText("Contracts linked to Merge / Split history must be retained.");
});
