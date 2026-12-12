# Get a floor plan by location

## Current mock endpoint

GET /api/mock/floor-plans/{buildingId}/{floorId}

The endpoint is used by the Floor Plan Editor and commercial workspace when loading a location without a saved local draft.

## Supported demo locations

| buildingId | floorId | Response |
| --- | --- | --- |
| terminal-2 | floor-1 | Seeded Floor 1 plan, including its background and 14 demo spaces |
| terminal-2 | floor-2 | Empty editable plan with a 1040 × 650 canvas, no background, no outline, no spaces, and no facilities |

Other locations return HTTP 404. Adding a building or floor requires an explicit fixture and catalog entry.

## Successful response

HTTP 200 returns the validated `DocumentData` JSON object directly. `meta`, `background`, `blocks`, and `settings` are required. The shared plan schema also supports optional `canvas`, `outline`, `facilities`, and `spaceChanges`. The GET route returns seed data, so changes made in the Editor do not appear in this response. [Plan JSON schema](../JSON_SCHEMA.md)

The blank Floor 2 response keeps the selected building and floor in meta. Its background is null, its collections are empty, and grid settings remain enabled so drawing can start immediately.

## Error response

HTTP 404 with a structured error object containing FLOOR_PLAN_NOT_FOUND and a human-readable message.

## Production contract

Recommended route after moving to Express:

GET /api/v1/buildings/{buildingId}/floors/{floorId}/plan

Recommended query parameters include revision and include=features,facilities,coordinateFrame. Use ETags or a revision identifier for cache validation. The API should return the currently published revision to viewer clients and an explicitly requested draft revision to authorized editor clients.

## Persistence

The endpoint is fixture-backed and read-only. Editor drafts, including Merge / Split history, are stored in browser localStorage by building and floor. Uploaded backgrounds are stored in IndexedDB under a related location key. Save and Publish are local operations.
