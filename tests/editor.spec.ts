import { test, expect } from "@playwright/test";
import { blankFloorDocument, seedBlock, seedDocument } from "../src/lib/seed";
import { fitView } from "../src/lib/planView";
import { readFile } from "node:fs/promises";
test("loads the 2D editor, hides the isometric button, and persists edits",async({page})=>{
 page.on("pageerror",error=>console.error("BROWSER PAGE ERROR:",error.stack));
 await page.goto("/");await expect(page.getByText("Floor Plan Editor").first()).toBeVisible();
 await expect(page.getByText("14 spaces")).toBeVisible();
 await page.getByLabel("Space name").fill("Test kiosk");
 await page.getByRole("button",{name:"Save",exact:true}).last().click();
 await expect(page.getByRole("status")).toContainText("Saved locally");
 await page.reload();await expect(page.getByLabel("Space name")).toHaveValue("Test kiosk");
 await expect(page.getByRole("button",{name:"Isometric",exact:true})).toHaveCount(0);await expect(page.getByLabel("Isometric preview of floor plan")).toHaveCount(0);
 await expect(page.getByRole("button",{name:"2D editor"})).toBeEnabled();await expect(page.getByTestId("canvas-shell")).toBeVisible();
 await page.getByRole("button",{name:"Reset demo data"}).click();
});
test("draws a rectangle, duplicates and deletes it",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Rectangle",exact:true}).click();const canvas=page.getByTestId("canvas-shell");const box=await canvas.boundingBox();if(!box)throw Error("Canvas unavailable");await page.mouse.move(box.x+65,box.y+70);await page.mouse.down();await page.mouse.move(box.x+175,box.y+140);await page.mouse.up();await expect(page.getByText("N01",{exact:true}).first()).toBeVisible();await page.locator(".right-panel").getByRole("button",{name:"Duplicate"}).click();await expect(page.getByText("N01-1",{exact:true}).first()).toBeVisible();await page.locator(".right-panel").getByRole("button",{name:"Delete"}).click();await page.getByRole("button",{name:"Reset demo data"}).click();
});
test("switches between the seeded first floor and an independent blank second floor", async ({ page }) => {
  const legacy = seedDocument();
  legacy.blocks.find(block => block.id === "k5")!.name = "Legacy Floor 1 kiosk";
  await page.addInitScript(doc => {
    const key = "dmk-floorplan-document-v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(doc));
  }, legacy);
  await page.goto("/");
  const floor = page.getByRole("combobox", { name: "Floor", exact: true });
  await floor.selectOption({ label: "Floor 2" });
  await expect(page.getByText("Edit mode · 0 spaces", { exact: true })).toBeVisible();
  await expect(page.getByText("Upload a reference or draw the floor boundary.")).toBeVisible();

  const canvas = page.getByTestId("canvas-shell");
  const bounds = await canvas.boundingBox();
  if (!bounds) throw Error("Canvas unavailable");
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await page.mouse.move(bounds.x + 60, bounds.y + 50);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 150, bounds.y + 120);
  await page.mouse.up();
  await expect(page.getByText("Edit mode · 1 spaces", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).last().click();

  await floor.selectOption({ label: "Floor 1" });
  await expect(page.getByText("Edit mode · 14 spaces", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Space name")).toHaveValue("Legacy Floor 1 kiosk");
  await floor.selectOption({ label: "Floor 2" });
  await expect(page.getByText("Edit mode · 1 spaces", { exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "N01 · New Space", exact: true })).toHaveCount(1);

  await page.goto("/floor-plan");
  await page.getByRole("combobox", { name: "Floor", exact: true }).selectOption({ label: "Floor 2" });
  await expect(page.getByText("No spaces match these filters.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Floor plan map" }).getByRole("button", { name: /^N01 ·/ })).toBeVisible();
  await page.getByRole("link", { name: "Full Detail", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Full Space Detail · N01" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Floor Plan" }).click();
  await expect(page.getByRole("combobox", { name: "Floor", exact: true })).toHaveValue("Floor 2");
  await expect(page.getByRole("region", { name: "Floor plan map" }).getByRole("button", { name: /^N01 ·/ })).toHaveAttribute("aria-pressed", "true");
});

test("rejects reused space IDs and skips IDs already used on another floor", async ({ page }) => {
  const floorOne = seedDocument();
  for (const code of ["n01", "N02-1", "N02-3"]) {
    floorOne.blocks.push(seedBlock(code, "Reserved", "Retail", "Vacant", "rectangle", 100, 100, 60, 60, "#9fe2b9"));
  }
  await page.addInitScript(plan => {
    localStorage.setItem("dmk-floorplan-document-v1:terminal-2:floor-1", JSON.stringify(plan));
  }, floorOne);
  await page.goto("/");
  await page.getByRole("combobox", { name: "Floor", exact: true }).selectOption("Floor 2");
  await expect(page.getByText("Edit mode · 0 spaces", { exact: true })).toBeVisible();
  const box = await page.getByTestId("canvas-shell").boundingBox();
  if (!box) throw new Error("Canvas unavailable");
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await page.mouse.move(box.x + 60, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 150, box.y + 120);
  await page.mouse.up();

  const code = page.getByRole("textbox", { name: "Space ID" });
  await expect(code).toHaveValue("N02");
  await code.fill("  r04  ");
  await expect(page.getByText('Space ID "r04" is already used on Terminal 2 / Floor 1.')).toBeVisible();
  await code.press("Enter");
  await expect(page.locator(".property-id")).toHaveText("N02");
  await page.locator(".right-panel").getByRole("button", { name: "Duplicate" }).click();
  await expect(code).toHaveValue("N02-2");
  await page.getByRole("combobox", { name: "Find a space" }).selectOption({ label: "N02 · New Space" });
  await page.getByRole("button", { name: "Split space", exact: true }).click();
  const split = page.getByRole("dialog", { name: "Split space" });
  await split.getByLabel("Reason").fill("Create two new spaces");
  await split.getByRole("button", { name: "Apply split" }).click();
  await expect(page.getByRole("option", { name: /^N03 ·/ })).toHaveCount(1);
  await expect(page.getByRole("option", { name: /^N04 ·/ })).toHaveCount(1);
  await expect(page.getByRole("option", { name: /^N02 ·/ })).toHaveCount(0);

  const badPlan = blankFloorDocument("Terminal 1", "Floor 3");
  badPlan.blocks = [seedBlock("R04", "Conflicting import", "Retail", "Vacant", "rectangle", 100, 100, 60, 60, "#9fe2b9")];
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: "duplicate.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(badPlan)),
  });
  await expect(page.getByRole("status")).toContainText('Import failed: Space ID "R04" is already used on Terminal 2 / Floor 1.');
  await expect(page.getByText("Edit mode · 3 spaces", { exact: true })).toBeVisible();
});

test("can repair a cross-floor conflict in an existing draft", async ({ page }) => {
  const legacyFloor = blankFloorDocument("Terminal 2", "Floor 2");
  legacyFloor.blocks = [seedBlock("R04", "Legacy shop", "Retail", "Vacant", "rectangle", 100, 100, 60, 60, "#9fe2b9")];
  await page.addInitScript(plan => {
    const key = "dmk-floorplan-document-v1:terminal-2:floor-2";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(plan));
  }, legacyFloor);
  await page.goto("/");
  await page.getByRole("combobox", { name: "Floor", exact: true }).selectOption("Floor 2");
  await page.getByRole("combobox", { name: "Find a space" }).selectOption("r04");
  const code = page.getByRole("textbox", { name: "Space ID" });
  await expect(code).toHaveAttribute("aria-invalid", "true");
  await page.locator(".right-panel").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toContainText('Space ID "R04" is already used on Terminal 2 / Floor 1.');
  await code.fill(" F2-R04 ");
  await code.press("Enter");
  await page.locator(".right-panel").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved locally");
  await page.reload();
  await expect(page.getByRole("option", { name: "F2-R04 · Legacy shop" })).toHaveCount(1);
});

test("keeps edits made while the next floor is loading", async ({ page }) => {
  let releaseFloor!: () => void;
  const floorIsReady = new Promise<void>(resolve => { releaseFloor = resolve; });
  await page.route("**/api/mock/floor-plans/terminal-2/floor-2", async route => {
    await floorIsReady;
    await route.continue();
  });
  await page.goto("/");
  const floor = page.getByRole("combobox", { name: "Floor", exact: true });
  try {
    await floor.selectOption("Floor 2");
    await expect(floor).toBeDisabled();
    await page.getByLabel("Space name").fill("Change during loading");
  } finally {
    releaseFloor();
  }
  await expect(floor).toHaveValue("Floor 2");
  await floor.selectOption("Floor 1");
  await expect(page.getByLabel("Space name")).toHaveValue("Change during loading");
});
test("slides shops flush and prevents new overlapping footprints", async ({ page }) => {
  const doc = seedDocument();
  const canvas = { width: 800, height: 500 };
  doc.canvas = canvas;
  doc.background = null;
  doc.facilities = [];
  doc.settings.snap = false;
  doc.blocks = [
    seedBlock("K5", "Moving shop", "Retail", "Vacant", "rectangle", 60, 60, 80, 60, "#a7e4c3"),
    seedBlock("K6", "Fixed shop", "Retail", "Vacant", "rectangle", 203, 60, 90, 200, "#ffe078"),
  ];
  const key = "dmk-floorplan-document-v1";
  await page.addInitScript(({ key, doc }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(doc));
  }, { key, doc });
  await page.goto("/");
  const spaceCount = (count: number) => page.getByText(new RegExp(`Edit mode.*\\b${count} spaces$`));
  await expect(spaceCount(2)).toBeVisible();
  const viewport = await page.getByTestId("canvas-shell").locator(".konvajs-content").boundingBox();
  if (!viewport) throw Error("Canvas unavailable");
  const { zoom, pan } = fitView(viewport, canvas);
  const move = (x: number, y: number, steps = 1) =>
    page.mouse.move(viewport.x + pan.x + x * zoom, viewport.y + pan.y + y * zoom, { steps });

  await move(100, 90);
  await page.mouse.down();
  await move(310, 155, 8);
  await move(332, 204, 8);
  await page.mouse.up();
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  const savedBlocks = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).blocks as typeof doc.blocks, key);
  await expect.poll(async () => (await savedBlocks())[0].geometry.x).toBeCloseTo(123, 5);
  expect((await savedBlocks())[0].geometry.y).toBeGreaterThan(170);
  await expect(page.getByText("K5 overlaps K6")).toHaveCount(0);

  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await move(250, 55);
  await page.mouse.down();
  await move(330, 120, 4);
  await page.mouse.up();
  await expect(spaceCount(2)).toBeVisible();

  await page.getByRole("button", { name: "Polygon", exact: true }).click();
  for (const [x, y] of [[250, 80], [340, 80], [340, 160], [250, 160]]) {
    await move(x, y);
    await page.mouse.down();
    await page.mouse.up();
  }
  await page.getByRole("button", { name: "Finish shape" }).click();
  await expect(spaceCount(2)).toBeVisible();

  await page.getByRole("button", { name: "Rectangle", exact: true }).click();
  await move(350, 60);
  await page.mouse.down();
  await move(430, 120, 4);
  await page.mouse.up();
  await expect(spaceCount(3)).toBeVisible();
});
test("keeps an irregular PNG transparent after saving and importing", async ({ page }) => {
  await page.goto("/");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 200;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#117060";
    ctx.fillRect(0, 0, 140, 200);
    ctx.fillRect(0, 0, 400, 70);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const drawingLayer = page.getByTestId("canvas-shell").locator("canvas").first();
  const inspectPlan = () => drawingLayer.evaluate(element => {
    const canvas = element as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
    for (let index = 3; index < data.length; index += 4) {
      if (!data[index]) continue;
      const pixel = (index - 3) / 4;
      const x = pixel % canvas.width, y = Math.floor(pixel / canvas.width);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (right < 0) return null;
    const width = right - left + 1, height = bottom - top + 1;
    const x = left + Math.round(width * 0.72);
    const colours = [0.2, 0.75].map(fraction => {
      return Array.from(ctx.getImageData(x, top + Math.round(height * fraction), 1, 1).data);
    });
    return { width, height, colours };
  });
  const samplePlan = async () => (await inspectPlan())?.colours;
  const expectedPixels = [[17, 112, 96, 255], [0, 0, 0, 0]];

  await page.locator('input[type="file"][accept*="png"]').setInputFiles({
    name: "test-plan.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  await expect(page.getByText("test-plan.png", { exact: true })).toBeVisible();
  await expect.poll(samplePlan).toEqual(expectedPixels);
  const original = (await inspectPlan())!;
  const width = page.getByLabel("Real width (m)", { exact: true });
  const length = page.getByLabel("Real length (m)", { exact: true });
  const apply = page.getByRole("button", { name: "Apply actual size", exact: true });
  await width.fill("40");
  await apply.click();
  await expect(page.getByText("Current size: 40 × 20 m", { exact: true })).toBeVisible();
  await expect.poll(async () => (await inspectPlan())?.width).toBeLessThan(original.width / 2);
  await length.fill("30");
  await apply.click();
  await expect(page.getByText("Current size: 60 × 30 m", { exact: true })).toBeVisible();
  await width.fill("40");
  await length.fill("30");
  await apply.click();
  await expect(page.getByText("Current size: 40 × 30 m", { exact: true })).toBeVisible();
  await expect.poll(async () => {
    const image = await inspectPlan();
    return image ? Math.abs(image.width / image.height - 4 / 3) : Infinity;
  }).toBeLessThan(0.06);
  await expect(page.locator(".grid-setting")).toContainText("1 m × 1 m");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(page.getByRole("status")).toContainText("Saved locally");
  await page.reload();
  await expect(page.getByText("test-plan.png", { exact: true })).toBeVisible();
  await expect(page.getByText("Current size: 40 × 30 m", { exact: true })).toBeVisible();
  await expect.poll(samplePlan).toEqual(expectedPixels);

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const exported = await readFile(await (await downloading).path()!);
  expect(JSON.parse(exported.toString()).background.dataUrl).toBe(`data:image/png;base64,${png}`);
  expect(JSON.parse(exported.toString()).background.realSizeM).toEqual({ width: 40, height: 30 });
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("test-plan.png", { exact: true })).toHaveCount(0);
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: "layout.json", mimeType: "application/json", buffer: exported,
  });
  await expect(page.getByText("test-plan.png", { exact: true })).toBeVisible();
  await expect.poll(samplePlan).toEqual(expectedPixels);
});
test("keeps grid spacing fixed while zooming and saves a hand-drawn outline", async ({ page }) => {
  await page.goto("/");
  const scale = page.getByLabel("Scale", { exact: true });
  const canvas = page.getByTestId("canvas-shell");
  await expect(scale).toHaveValue("100");
  await expect(page.getByRole("button", { name: "Grid", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(canvas).toHaveCSS("cursor", "grab");
  await expect(page.locator(".grid-setting")).toContainText("1 m × 1 m");
  await scale.selectOption("1000");
  await expect(page.locator(".grid-setting")).toContainText("10 m × 10 m");
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(page.locator(".grid-setting")).toContainText("10 m × 10 m");
  await page.getByRole("button", { name: "Fit to screen", exact: true }).click();
  const box = (await canvas.boundingBox())!;
  const backgroundEdge = () => canvas.locator("canvas").first().evaluate(element => {
    const image = element as HTMLCanvasElement;
    const row = image.getContext("2d")!.getImageData(0, Math.floor(image.height / 2), image.width, 1).data;
    return row.findIndex((value, index) => index % 4 === 3 && value > 0);
  });
  await expect.poll(backgroundEdge).toBeGreaterThanOrEqual(0);
  const edge = await backgroundEdge();
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 58, box.y + 8, { steps: 5 });
  await page.mouse.up();
  await expect.poll(backgroundEdge).toBeGreaterThan(edge);
  await page.getByRole("button", { name: "Fit to screen", exact: true }).click();

  await page.getByRole("button", { name: "Draw plan outline", exact: true }).click();
  for (const [x, y] of [[0.2, 0.27], [0.68, 0.27], [0.68, 0.7], [0.45, 0.48], [0.2, 0.7]]) {
    await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  }
  await canvas.getByRole("button", { name: "Use as background" }).click();
  await expect(page.getByText("Drawn plan outline")).toBeVisible();
  await page.getByLabel("Real width (m)", { exact: true }).fill("30");
  await page.getByLabel("Real length (m)", { exact: true }).fill("70");
  await page.getByRole("button", { name: "Apply actual size", exact: true }).click();
  await expect(page.getByText("Current size: 30 × 70 m", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("dmk-floorplan-document-v1") ?? "{}");
    return { corners: saved.outline?.points.length, size: saved.outline?.realSizeM, background: saved.background, scale: saved.settings?.scale };
  })).toEqual({ corners: 5, size: { width: 30, height: 70 }, background: null, scale: 1000 });
  await page.reload();
  await expect(page.getByText("Drawn plan outline")).toBeVisible();
  await expect(scale).toHaveValue("1000");
  await page.getByRole("link", { name: "Floor Plan", exact: true }).click();
  await expect(page.locator("svg.floor-map > g > path").first()).toHaveAttribute("d", /^M .* Z$/);
});
test("undo and redo retain edited geometry after save",async({page})=>{
 await page.goto("/");
 const width=page.getByRole("spinbutton",{name:"Width px",exact:true});
 const originalWidth=await width.inputValue();
 await width.fill("126");await width.blur();await expect(width).toHaveValue("126");
 await page.getByRole("button",{name:"Undo"}).first().click();await expect(width).toHaveValue(originalWidth);
 await page.getByRole("button",{name:"Redo"}).first().click();await expect(width).toHaveValue("126");
 await page.getByRole("button",{name:"Save",exact:true}).last().click();
 await expect(page.getByRole("status")).toContainText("Saved locally");
 await page.reload();await expect(page.getByRole("spinbutton",{name:"Width px",exact:true})).toHaveValue("126");
 await page.getByRole("button",{name:"Reset demo data"}).click();
});
test("creates and edits a curved block with Bezier points",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Curved"}).click();
 const box=await page.getByTestId("canvas-shell").boundingBox();if(!box)throw Error("Canvas unavailable");
 for(const [x,y] of [[90,90],[180,100],[185,170],[95,175]])await page.mouse.click(box.x+x,box.y+y);
 await page.getByRole("button",{name:"Finish shape"}).click();await expect(page.getByLabel("Shape type")).toHaveValue("curve");
 const initialDownload=page.waitForEvent("download");await page.getByRole("button",{name:"Export JSON"}).click();const initial=JSON.parse(await readFile(await (await initialDownload).path()!,"utf8"));const initialPoints=initial.blocks.find((b:{spaceCode:string})=>b.spaceCode==="N01").geometry.points.length;
 await page.getByRole("button",{name:"Add point"}).click();
 const downloadPromise=page.waitForEvent("download");await page.getByRole("button",{name:"Export JSON"}).click();const download=await downloadPromise;const exported=JSON.parse(await readFile(await download.path()!,"utf8"));const added=exported.blocks.find((b:{spaceCode:string})=>b.spaceCode==="N01");expect(added.geometry.points).toHaveLength(initialPoints+1);expect(added.geometry.points[0].outX).toEqual(expect.any(Number));
 await page.getByRole("button",{name:"Reset demo data"}).click();
});
test("renders the first page of an uploaded PDF",async({page})=>{
 const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << >> >>","<< /Length 0 >>\nstream\n\nendstream"];
 let pdf="%PDF-1.4\n";const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(const offset of offsets.slice(1))pdf+=`${String(offset).padStart(10,"0")} 00000 n \n`;pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
 await page.goto("/");await page.locator('input[type="file"][accept*="pdf"]').setInputFiles({name:"plan.pdf",mimeType:"application/pdf",buffer:Buffer.from(pdf)});
 await expect(page.getByText("plan.pdf",{exact:true})).toBeVisible({timeout:15000});await page.getByRole("button",{name:"Reset demo data"}).click();
});
test("edit tools rotate, resize, duplicate, and delete the selection",async({page})=>{
 await page.goto("/");const tools=page.locator(".left-panel");
 await tools.getByRole("button",{name:"Rotate"}).click();await expect(page.getByRole("spinbutton",{name:"Rotation °",exact:true})).toHaveValue("15");
 const width=page.getByRole("spinbutton",{name:"Width px",exact:true});const expectedWidth=Math.round(Number(await width.inputValue())*1.1);
 await tools.getByRole("button",{name:"Resize"}).click();await expect(width).toHaveValue(String(expectedWidth));
 await tools.getByRole("button",{name:"Duplicate"}).click();await expect(page.getByText("K5-1",{exact:true}).first()).toBeVisible();
 await tools.getByRole("button",{name:"Delete"}).click();await expect(page.getByText("14 spaces")).toBeVisible();
 await page.getByRole("button",{name:"Reset demo data"}).click();
});
test("fits the reference plan, locates a space, and exports the full background",async({page})=>{
 await page.goto("/");
 await expect(page.getByText("AOT Terminal 2 · Floor 1",{exact:true})).toBeVisible();
 const zoom=page.locator(".floating-tools strong");
 const overview=await zoom.textContent();
 await page.getByLabel("Find a space").selectOption("r04");
 await expect(page.getByLabel("Space name")).toHaveValue("Travel Retail");
 await expect(zoom).not.toHaveText(overview!);
 await page.getByRole("button",{name:"Hide spaces"}).click();
 await expect(page.getByRole("button",{name:"Show spaces"})).toBeVisible();
 await page.getByRole("button",{name:"Fit to screen"}).click();
 await expect(zoom).toHaveText(overview!);
 const downloading=page.waitForEvent("download");
 await page.getByRole("button",{name:"Export JSON"}).click();
 const layout=JSON.parse(await readFile(await (await downloading).path()!,"utf8"));
 expect(layout.canvas).toEqual({width:6160,height:2784});
 expect(layout.background.dataUrl).toMatch(/^data:image\/webp;base64,/);
 expect(layout.blocks).toHaveLength(14);
});
test("opens a previously saved layout in its original coordinate system",async({page})=>{
 const layout=seedDocument();
 delete layout.canvas;
 layout.background=null;
 layout.meta.floor="Floor 3";
 const kiosk=layout.blocks.find(b=>b.id==="k5")!;
 kiosk.spaceCode="F3-K5";
 layout.blocks=[kiosk];
 kiosk.geometry={...kiosk.geometry,x:125,y:407,width:112,height:76};
 await page.addInitScript(doc=>{
   if(!localStorage.getItem("dmk-floorplan-document-v1"))localStorage.setItem("dmk-floorplan-document-v1",JSON.stringify(doc));
 },layout);
 await page.goto("/");
 await expect(page.getByRole("combobox",{name:"Floor",exact:true})).toHaveValue("Floor 3");
 await expect(page.getByRole("spinbutton",{name:"Width px",exact:true})).toHaveValue("112");
 await page.getByLabel("Space name").fill("Saved legacy kiosk");
 await page.getByRole("button",{name:"Save",exact:true}).last().click();
 await expect(page.getByRole("status")).toContainText("Saved locally");
 await page.reload();
 await expect(page.getByLabel("Space name")).toHaveValue("Saved legacy kiosk");
 await expect(page.getByRole("spinbutton",{name:"X position px",exact:true})).toHaveValue("125");
});
