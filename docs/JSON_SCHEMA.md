# JSON document

## Multi-floor demo documents

The Floor Plan Editor stores each building and floor as a separate browser-local document. The existing Terminal 2 Floor 1 seed remains intact. Terminal 2 Floor 2 starts as an empty 1040 × 650 canvas with grid enabled, no background, no outline, no blocks, and no facilities. Saving a draft on one floor does not replace another floor's document or uploaded image.

The original localStorage document is associated with the location in its metadata. A save to a different floor first preserves that document and its legacy IndexedDB image under the original location. The Editor reopens the most recently saved location.

Local tenant and lease records can include a `location` object with `building` and `floor`. Older records without that object belong to Terminal 2 Floor 1. Viewer actions use the selected location. Tenant Directory filters by terminal. Reports calculates the overview and contract history across saved floors, and the detail table defaults to Terminal 2 Floor 1. [Commercial mock payloads](api/commercial-workspace.md)

Lease records can include `minGuaranteeRate`, an optional nonnegative number in THB per m². For example, `"minGuaranteeRate": 1450` records a rate of 1,450 THB/m². Older records may omit the field. The dashboard leaves those rates blank and excludes them from the minimum guarantee average.

The Tenant Directory mock projects `photoId` and optional billing information alongside the lease row. The photo catalog is shared with the floor plan fixtures. Sample deposits, invoices, and certificate validity come from `data/seed/lease-billing.json` and match both the lease record ID and its contract number. These fields are supplied by the API response. [Directory fields](api/commercial-workspace.md#directory-image-and-billing-fields)

Space ID (`blocks[].spaceCode`) is unique across all buildings and floors in the browser workspace. Editor validation trims surrounding whitespace and compares without regard to letter case. Drawing, duplication, and splitting skip IDs already in use. JSON imports and saves reject conflicting IDs. Preexisting conflicts remain visible for correction in the Editor.

## Browser storage

| Storage | Key or store | Data |
| --- | --- | --- |
| localStorage | `dmk-floorplan-document-v1:{buildingId}:{floorId}` | Plan and Merge / Split snapshots, with background metadata |
| localStorage | `dmk-floorplan-document-v1`, `dmk-floorplan-active-location-v1` | Legacy-compatible copy and the Editor's last saved location |
| IndexedDB | `dmk-floorplan-assets` database, `images` store | Background images keyed by `background:dmk-floorplan-document-v1:{buildingId}:{floorId}`. Legacy images may use `current`. |
| localStorage | `dmk-tenants-v1` | Demo tenant and lease records, including optional embedded WebP logos |
| localStorage | `dmk-admin-v1` | Preferences, user and role records, zone defaults, alert rules, terminals, buildings, and registered floors |
| localStorage | `dmk-audit-v1` | Saved Admin, Editor, and tenant changes with an actor, timestamp, action, target, and optional details |

Storage belongs to the current browser profile and origin. Plan JSON export bundles plan data and its background. It does not include tenant records, logos, or workspace settings.

## Space changes and contract references

Plans may include `spaceChanges`. A Merge/Split entry stores `id`, `kind`, UTC `occurredAt`, `actor`, `reason`, and full `before` and `after` arrays of space snapshots. `blocks` holds the current active geometry. Historical codes stay reserved. An exact restoration records `restoresMergeId`, and undo marks affected history as `reverted` while retaining the snapshots. Saved history is retained on save and JSON export. Reset is unavailable on a floor containing this history.

Contracts linked to a space recorded in those events retain the signing code and are protected from removal in the Tenant directory.

The signing code in a local tenant record is `spaceCode`. The contract-history response presents it as `contractSpaceId` and derives `currentSpaceIds` and `history` from the current plan and its events. A split can yield multiple current IDs. The derived list is separate from the original record. [Space operations mock API](api/space-operations.md)

## Plan payload

The optional `facilities` array contains 2D amenity markers and marked areas. Each item stores `id`, `type`, `iconType`, `name`, `floorId`, position, size, rotation, label visibility, and details. Escalator directions, restroom symbols, and exit variants are encoded in `iconType`. ATMs can also include `bank`. When present, `boundary.points` and `boundary.icon` use coordinates from 0 to 1 relative to the object's width and height. This keeps the boundary and symbol aligned when the object is resized.

The optional `canvas` object records the drawing width and height in pixels. The bundled Terminal 2 drawing uses 6160 × 2784. Layouts saved before this field was added use the original 1040 × 650 canvas. New backgrounds set `keepAspect` to fit the image around the canvas center. Existing backgrounds without this field keep their original placement.

Uploaded backgrounds may include `background.realSizeM` with `width` and `height` (floor length), both in metres. A hand-drawn background uses `outline.points` (a closed polygon in plan coordinates) and optional `outline.realSizeM` instead. Real dimensions resize only the image or outline at 10 plan units per metre. The image uses its existing position anchor, and the outline keeps the upper-left corner of its bounds fixed. A single supplied dimension preserves the current proportions. The grid stays aligned to plan coordinates, clipped to the resized surface. At scale 1:100 each cell covers 1 m, at scale 1:1000 each covers 10 m, and zoom only changes the on-screen projection. The settings object retains `gridSize` for compatibility with older files.

Exported JSON has `meta`, `background`, `blocks`, and `settings`. The optional fields are `canvas`, `outline`, `facilities`, and `spaceChanges`. `meta` carries project, building, floor, version, demo publish flag and update time. `background` is nullable and contains image metadata plus an embedded data URL in portable exports. Each block has an internal `id`, business-facing `spaceCode`, zoning, status, geometry, style, visibility, lock flag, notes and tags. Geometry uses `type`, position, positive dimensions, rotation in degrees, points, corner radius, and extrusion height. Polygon and curve points are local to the block and require at least three anchors. Curve points can include `inX`, `inY`, `outX`, and `outY` Bézier controls. Zod validates imports and saved plans.

`blocks[].zoning` is a trimmed name of 1–80 characters. Saved blocks and historical snapshots keep their zone name and colors. Changing a zone in the Editor writes the selected master name, fill, and border into that block. [Zone master settings](ADMIN.md)

## Floor Plan Viewer mock API

`GET /api/mock/floor-plan/spaces` serves the version 1 demo fixture from [floor-plan-insights.json](../data/seed/floor-plan-insights.json). The response includes `demo: true` and `currency: "THB"`. Geometry, editing state, and current tenant records use the existing browser storage.

| Data | Fields and suggested database keys |
| --- | --- |
| Space insights | `spaceId` references the internal space `id`, which can also be recovered from historical snapshots. Optional `photoId` selects a storefront image. |
| Photos | `photos` is keyed by photo ID with `url`, `alt`, `author`, `sourceUrl`, `license`, and `licenseUrl`. `photoByZoning` supplies a sample image when the space has no assigned photo. |
| Monthly revenue | One row per `spaceId` and `period` (`YYYY-MM`). `amountThb` is an aggregate in baht. Empty arrays mean no sample data. |
| Utility systems | `utility` is nullable. Layout dimensions are `widthM` and `lengthM`. Each system has a `kind`, unique reference within the space, name, status, nullable reading and unit, and a diagram route using normalized 0–100 coordinates. |
| Lease history | One row per `leaseHistory[].id` and `spaceId`, with tenant name, contract number, ISO dates, and `monthlyRentThb`. |

The two example photos are locally cached 960px Wikimedia Commons thumbnails for [The Coffee Bean at LAX](https://commons.wikimedia.org/wiki/File:The_Coffee_Bean_LAX_Airport.jpg) and [duty-free storefronts at Changi](https://commons.wikimedia.org/wiki/File:Changi_airport_T1_transit_area_2.jpg). The viewer crops them to fit the preview and displays the original source and license credit.
