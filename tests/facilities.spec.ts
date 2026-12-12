import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { DocumentData } from "../src/types/editor";

async function exportPlan(page: Page) {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  return readFile(await (await downloading).path()!);
}

test("places facility symbols without changing the shop tools or space count", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/");
  const tools = page.locator(".panel-section").filter({ has: page.getByText("Facilities", { exact: true }) });
  const canvas = page.getByTestId("canvas-shell");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const panel = page.locator(".right-panel");
  const names = [
    ["Lift", "lift"], ["Restroom", "restroom"], ["Escalator", "escalator"], ["ATM", "atm"],
    ["Stairs", "stairs"], ["Exit", "exit"], ["Information", "information"], ["First Aid", "firstAid"],
    ["Security", "security"], ["Customer Service", "customerService"], ["Drinking Water", "drinkingWater"],
    ["Luggage Storage", "luggageStorage"], ["Charging", "charging"],
  ];
  for (const [index, [name, type]] of names.entries()) {
    await tools.getByRole("button", { name, exact: true }).click();
    if (name === "Lift") await expect(canvas.getByRole("status")).toContainText("Place Lift");
    if (name === "Restroom") await tools.getByLabel("Symbol", { exact: true }).selectOption("restroom-women");
    if (name === "Escalator") await tools.getByLabel("Direction", { exact: true }).selectOption("escalator-down");
    if (name === "Exit") await tools.getByLabel("Symbol", { exact: true }).selectOption("exit-emergency");
    await canvas.click({ position: { x: box.width * (.19 + .12 * (index % 6)), y: box.height * (.29 + .18 * Math.floor(index / 6)) } });
    await expect(panel.getByLabel("Facility type")).toHaveValue(type);
    if (name === "Lift") await panel.getByLabel("Facility name").fill("Lift L1");
    if (name === "ATM") await panel.getByLabel("Bank", { exact: true }).fill("Demo Bank");
  }
  await expect(page.getByText("14 spaces")).toBeVisible();
  const exported = JSON.parse((await exportPlan(page)).toString()) as DocumentData;
  expect(exported.facilities).toHaveLength(names.length);
  expect(exported.facilities?.map(facility => facility.type)).toEqual(names.map(([, type]) => type));
  expect(exported.facilities?.slice(0, 6)).toMatchObject([
    { name: "Lift L1", floorId: "Floor 1" }, { iconType: "restroom-women" }, { iconType: "escalator-down" },
    { bank: "Demo Bank" }, { type: "stairs" }, { iconType: "exit-emergency" },
  ]);

  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await page.mouse.move(box.x + box.width * .16, box.y + box.height * .25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .25, box.y + box.height * .34);
  await page.mouse.up();
  await expect(page.getByText("15 spaces")).toBeVisible();
  await expect(panel.getByLabel("Space name")).toHaveValue("New Space");
});

test("moves and edits a restroom boundary and preserves it through history and JSON", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/");
  const tools = page.locator(".panel-section").filter({ has: page.getByText("Facilities", { exact: true }) });
  const panel = page.locator(".right-panel");
  const canvas = page.getByTestId("canvas-shell");
  await tools.getByRole("button", { name: "Draw restroom boundary" }).click();
  await tools.getByLabel("Symbol", { exact: true }).selectOption("restroom-men");
  const box = (await canvas.boundingBox())!;
  const origin = { x: box.x + box.width * .30, y: box.y + box.height * .27 };
  const width = Math.round(box.width * .32), height = Math.round(box.height * .30);
  for (const [x, y] of [[0, 0], [width, 0], [width, height], [0, height]]) {
    await page.mouse.click(origin.x + x, origin.y + y);
  }
  await page.getByRole("button", { name: "Finish shape" }).click();
  const symbols = panel.getByLabel("Symbol", { exact: true });
  await expect(symbols).toHaveValue("restroom-men");
  await expect(symbols.locator("option")).toHaveText(["Unisex", "Men", "Women", "Wheelchair accessible"]);
  await symbols.selectOption("restroom-accessible");
  await panel.getByLabel("Facility name").fill("Accessible WC 1");
  await panel.getByLabel("Details").fill("Near the arrivals corridor");

  const xPosition = panel.getByRole("spinbutton", { name: /X position/ });
  const originalX = await xPosition.inputValue();
  await page.getByRole("button", { name: "Hide spaces" }).click();
  const move = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  await move(origin.x + width / 2, origin.y + height / 2, width * .2, height * .1);
  await expect(xPosition).toHaveValue(originalX);
  await move(origin.x + width * .2, origin.y + height * .25, width * .1, height * .05);
  await expect(xPosition).not.toHaveValue(originalX);
  const widthInput = panel.getByRole("spinbutton", { name: /Width/ });
  const widthBeforeDrag = await widthInput.inputValue();
  await move(origin.x + width * 1.1, origin.y + height * 1.05, 22, 16);
  await expect(widthInput).not.toHaveValue(widthBeforeDrag);
  await panel.getByRole("button", { name: "Rotate 15°" }).click();
  const rotation = panel.getByRole("spinbutton", { name: /Rotation/ });
  await expect(rotation).toHaveValue("15");
  const widthBefore = Number(await widthInput.inputValue());
  await panel.getByRole("button", { name: "Resize 110%" }).click();
  expect(Number(await widthInput.inputValue())).toBeCloseTo(widthBefore * 1.1, 1);
  await panel.getByRole("checkbox", { name: "Show label" }).uncheck();
  await panel.getByRole("button", { name: "Duplicate" }).click();
  await expect(panel.getByLabel("Facility name")).toHaveValue("Accessible WC 1 Copy");
  await panel.getByRole("button", { name: "Delete" }).click();
  const picker = tools.getByLabel("Find a facility");
  await expect(picker.locator("option")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect(picker.locator("option")).toHaveCount(3);
  await page.getByRole("button", { name: "Redo", exact: true }).first().click();
  await expect(picker.locator("option")).toHaveCount(2);
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(page.getByRole("status")).toContainText("Saved locally");
  await page.reload();
  await picker.selectOption({ label: "Accessible WC 1" });
  await expect(symbols).toHaveValue("restroom-accessible");
  await expect(rotation).toHaveValue("15");
  await expect(panel.getByRole("checkbox", { name: "Show label" })).not.toBeChecked();

  const exported = await exportPlan(page);
  const layout = JSON.parse(exported.toString()) as DocumentData;
  const room = layout.facilities?.[0];
  expect(room?.boundary?.points).toHaveLength(4);
  expect(room?.boundary?.icon.x).toBeCloseTo(.7, 1);
  expect(room?.boundary?.icon.y).toBeCloseTo(.6, 1);
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(picker).toHaveCount(0);
  await page.locator('input[accept*="json"]').setInputFiles({ name: "plan.json", mimeType: "application/json", buffer: exported });
  await picker.selectOption({ label: "Accessible WC 1" });
  await expect(panel.getByLabel("Details")).toHaveValue("Near the arrivals corridor");
});
