# Feature inventory

## Floor Plan Editor

| Area | Current behavior |
| --- | --- |
| Floors | Terminal 2 Floor 1 comes with a reference drawing and 14 sample spaces. Floor 2 opens as a blank, grid-enabled plan. Drafts are separated by building and floor. |
| Drawing | Draw rectangles, rounded rectangles, polygons, and Bézier curves. Edit points and handles. Adjust geometry, styling, zoning, status, visibility, lock, and layer order in the property panel. |
| Map controls | Find and locate a space, fit the plan, zoom at the pointer, pan, and hide space overlays. Grid and snap are separate settings. The Editor toolbar exposes 2D editing. |
| Background and scale | Upload PNG, JPEG, WEBP, or PDF up to 20 MB, or draw a custom outline. PDF import renders page 1. Set the width and length in metres. A single dimension keeps the current ratio. The default scale is 1:100 and zoom leaves the plan's grid spacing unchanged. |
| Facilities | Place amenity markers or trace a restroom boundary. Adjust labels, position, rotation, dimensions, and details. |
| Space IDs | Spaces use globally unique codes within the browser workspace. Compare codes without case or surrounding whitespace. Historical Merge / Split codes remain reserved. The editor allows touching edges and checks for footprint collisions. |
| Draft and exchange | Save and autosave locally, undo/redo, import/export plan JSON, and set the demo publish flag. Reset restores the current floor's starting point when it has no Merge / Split history. |

The Editor can work with its seed or a blank floor without an uploaded image. The Viewer displays the saved local draft, including plans that have yet to be marked published.

## Merge / Split

- Merge visible, unlocked spaces with shared edges into one continuous footprint. Gaps, point-only contact, overlaps, and holes are rejected. Existing inputs and their geometry are retained in history. The result receives a new Space ID.
- Choose a split preset or restore the exact source footprints from the preceding merge. Restoration returns the original IDs. A different split receives new IDs for every piece.
- Every change records the operator, reason, UTC timestamp, and before/after snapshots. The Editor uses the demo identity **Demo Admin**. Undo retains the event in history and marks it reverted.
- Contract records retain their signing Space ID. The Viewer and reports can resolve old IDs to current descendants. The Tenant directory protects contracts linked to Merge / Split history from removal. [API and examples](api/space-operations.md)

## Floor Plan Viewer and commercial pages

| Page | Current behavior |
| --- | --- |
| Floor Plan Viewer | Select building, floor, and space. Filter by status, zoning, contract expiry, or search text, including historical Space IDs. Pan and zoom on desktop or use touch gestures on mobile. Raised blocks are rendered in SVG for read-only map inspection. |
| Full Space Detail | View space facts, sample photos and revenue, utility diagrams, marked floor facilities, space history, and lease history. The URL can retain the building and floor and open a historical space. |
| Contracts | Issue demo contracts with Pending status for eligible spaces. View and print the local contract record, including via the browser's Save as PDF option. |
| Tenant Directory | Terminal selector, lease KPIs, searchable table with expiry bands and zoning/status filters, and a selected lease panel with a demo storefront photo, lease summary, and sample compliance and billing data. The panel links to the full space detail and opens visible spaces on the plan. The workspace supports add, edit, remove and CSV export. Shop logos are resized to at most 256 px per side and stored with the tenant record. |
| Report & Analytics | Four KPI cards, sample billed revenue with a monthly target line, estimated rent share by zoning, a floor occupancy table, and three distinct expiry bands. The detail table starts on Terminal 2 Floor 1 and supports floor, type and text filters, sorting, and Excel-compatible CSV export. It shows the minimum guarantee per m² when a lease has a recorded value. Contract History searches saved floors by signing or current code and supports a separate CSV export. A print action supports browser PDF output. |
| Admin | Users and role permissions, user access toggles, zone colors, expiry alert rules, the terminal/building/floor registry, and the system audit log. Workspace preferences remain available under Commercial settings. [Administration](ADMIN.md) |

The demo has browser-local persistence and mock HTTP endpoints. Shared workspaces, production authentication, billing, and live navigation are outside the current runtime. [Current and target architecture](architecture/mock-to-production.md)

The solid `#03a9f4` header and white navigation remain visible during vertical page scroll. All pages share the palette defined in `src/app/workspace-theme.css`. On narrow screens the navigation wraps, dashboard panels stack, and data tables scroll horizontally within their cards.

Report & Analytics uses the shared page bar and standard button sizes for export and table controls. Links to the report sections sit directly below the page bar.

The Tenant Directory has Terminal and Floor selectors above the KPIs. Floor options come from the selected terminal's loaded plans. Changing the terminal returns the floor filter to All Floors. Both selectors scope the KPI and expiry counts, table and selected lease, directory CSV, and available spaces in the new lease form. Search, expiry, zoning, and status filters can be combined with the location selection. On narrow screens the filter controls wrap and the lease panel appears below the table.
