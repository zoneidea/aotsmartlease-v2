import { expect, test } from "@playwright/test";

test("assigns a custom role and persists module permissions", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: "New Role Group" }).click();
  await page.locator('[name="roleName"]').fill("Lease Auditor");
  await page.getByRole("button", { name: "Add Role Group" }).click();
  const permission = page.getByRole("checkbox", { name: "Tenants & Lease Contracts · View", exact: true });
  await permission.check();
  await page.getByRole("button", { name: "Save Role Changes" }).click();
  await page.getByLabel("Role for Commercial Viewer").selectOption({ label: "Lease Auditor" });
  await page.reload();
  await page.getByRole("button", { name: "Lease Auditor", exact: true }).click();
  await expect(permission).toBeChecked();
  await expect(page.getByLabel("Role for Commercial Viewer").locator("option:checked")).toHaveText("Lease Auditor");
});

test("copies zone fill and border into Editor and protects used zones", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: /Zone Category Colors/ }).click();
  await expect(page.getByRole("button", { name: "Delete zone Retail", exact: true })).toBeDisabled();
  await page.getByLabel("New zone", { exact: true }).fill("Temporary Zone");
  await page.getByLabel("New zone fill").fill("#d0e8f0");
  await page.getByLabel("New zone border").fill("#123456");
  await page.getByRole("button", { name: "Add Zone" }).click();
  await expect(page.getByRole("button", { name: "Delete zone Temporary Zone" })).toBeEnabled();
  await page.getByRole("link", { name: "Floor Plan Editor", exact: true }).click();
  await page.getByRole("combobox", { name: "Zoning", exact: true }).selectOption("Temporary Zone");
  await expect(page.getByLabel(/Block color/)).toHaveValue("#d0e8f0");
  await expect(page.getByLabel(/Border color/)).toHaveValue("#123456");
  await page.locator(".header-save").click();
  await expect(page.getByRole("status").filter({ hasText: "Saved locally" })).toBeVisible();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await page.getByRole("button", { name: /Zone Category Colors/ }).click();
  await expect(page.getByRole("button", { name: "Delete zone Temporary Zone" })).toBeDisabled();
  await page.getByRole("button", { name: /System Audit Log/ }).click();
  await expect(page.getByText("Saved floor plan", { exact: true })).toBeVisible();
});

test("uses enabled expiry rules and registered floors in Viewer", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: /Alert & Expiry Colors/ }).click();
  const form = page.getByRole("form", { name: "Add alert rule" });
  await form.getByLabel("Rule label").fill("Test expiry");
  await form.getByLabel("Days before expiry").fill("45");
  await form.getByRole("button", { name: "Add Rule" }).click();
  await page.getByRole("button", { name: /Terminals & Buildings/ }).click();
  await expect(page.getByRole("button", { name: "Delete building Terminal 2", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Delete Floor 2 in Terminal 2", exact: true })).toBeDisabled();
  await page.getByLabel("New terminal").fill("Test Terminal");
  await page.getByRole("button", { name: "Add Terminal" }).click();
  await page.getByLabel("Target terminal").selectOption({ label: "Test Terminal" });
  await page.getByRole("textbox", { name: "Building name", exact: true }).fill("Test Pier");
  await page.getByRole("textbox", { name: "Building code", exact: true }).fill("TEST-PIER");
  await page.getByRole("button", { name: "Add Building" }).click();
  await page.getByLabel("New floor in Test Pier").fill("Floor 4");
  await page.locator(".master-tile").filter({ has: page.getByLabel("New floor in Test Pier") }).getByRole("button", { name: "Add Floor" }).click();
  await page.getByRole("link", { name: "Floor Plan", exact: true }).click();
  await expect(page.getByRole("button", { name: /Expiring ≤ 45 days/ })).toBeVisible();
  await page.getByRole("combobox", { name: "Building", exact: true }).selectOption("Test Pier");
  await expect(page.getByRole("combobox", { name: "Floor", exact: true })).toHaveValue("Floor 4");
  await expect(page.getByRole("heading", { name: "Test Pier · Floor 4" })).toBeVisible();
});
