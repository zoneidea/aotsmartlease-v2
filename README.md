# DMK SmartSpace

Demo editor and commercial workspace. Terminal 2 Floor 1 has a reference drawing and fourteen sample spaces. Floor 2 starts empty. All spaces, statuses, and the publish state are **DEMO DATA** stored in the browser.

## Run

```powershell
npm ci
npm run dev
```

Open `http://localhost:3000`. Use Node.js 22.13 or a newer supported release. The minimum comes from the PDF.js version in the lockfile. The demo requires no environment variables. Installing dependencies copies the PDF worker to `public/`. Playwright E2E tests use Microsoft Edge. [Development and testing guide](docs/DEVELOPMENT.md)

## Workspace pages

| Route | Page |
| --- | --- |
| `/` | Floor Plan Editor |
| `/floor-plan` | Floor Plan Viewer |
| `/floor-plan/{spaceId}` | Active or historical space and contract details |
| `/tenants` | Demo tenant directory |
| `/reports` | Report & Analytics and searchable contract history |
| `/admin` | Demo workspace settings and sample users |

## Using the editor

- The built-in plan uses the original 6160 × 2784 pixel drawing from page 1 with the blank sheet margins removed. The 14 editable spaces, codes, and tenant assignments are demo examples. Existing saved layouts open in their original coordinate system.
- Use the space picker or **Locate** to zoom to a footprint. **Hide spaces** reveals the original drawing. The wheel zooms around the pointer, the middle mouse button pans while tracing, and **Fit to screen** restores the overview. Use **Undo point** to correct the current trace. Grid spacing and geometry are in drawing pixels.
- Choose Rectangle or Rounded, then drag on the canvas. Choose Polygon or Curved, click at least three points, then double-click or use **Finish shape**. Select a space and use **Edit points** to drag anchors. Curve control handles are draggable. Double-click an anchor to remove it; **Add point** is in properties.
- Select a block to drag it, use the corner handles to resize, or the top handle to rotate. The right panel edits geometry, style, metadata, layer order, visibility, and lock state. Duplicate and Delete are at the bottom. Ctrl+Z and Ctrl+Y use the history.
- Upload PNG, JPG, WEBP, or PDF in the left panel. Use a PNG with transparency for an irregular floor outline. The first PDF page is rendered. Replace and remove controls are there too. A replacement fits inside the current canvas at its original aspect ratio. Existing spaces keep their coordinates and may need alignment to the new image.
- Save and autosave store geometry and change history in localStorage and plan images in IndexedDB by building and floor. Switching locations saves pending edits. Reset is available on floors without Merge / Split history. JSON Export includes the plan, background, and recorded space changes. Publish sets a local demo flag.
- Space IDs are unique across buildings and floors within the browser workspace. **Merge spaces** combines adjoining footprints under a new ID. **Split space** either restores the exact original footprints and IDs or assigns new IDs. Enter a reason for each operation.
- Use the Floor Plan Viewer to see raised blocks, space details, and local demo contracts. Full Detail links preserve the selected building and floor.
- Under **Facilities**, choose a symbol and click the 2D plan. For a restroom area, select **Draw restroom boundary**, click at least three corners, then use **Finish shape**. Drag the selected area's symbol to position it within the room. Facility properties support sizing, rotation, labels, and details. Facilities use the same Undo/Redo, browser storage, and JSON import/export as the plan and are shown in the 2D editor.

## Documentation

See the [documentation index](docs/README.md) for the current feature guide, data model, mock APIs, proposed PostgreSQL schema, architecture, and verification commands. Every change must update the corresponding documentation and the [change log](docs/CHANGELOG.md), as required by [AGENTS.md](AGENTS.md).

The layout follows [docs/reference/floorplan-editor-reference.png](docs/reference/floorplan-editor-reference.png). The built-in reference image is bundled with the app and included in JSON exports.
