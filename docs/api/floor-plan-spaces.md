# Get floor plan storefront insights

## Current mock endpoint

GET /api/mock/floor-plan/spaces

The Floor Plan Viewer and full space details call this endpoint for storefront photos, revenue history, utility diagrams, and previous lease records. Reports use the Floor 1 fixture to enrich contract history.

## Query parameters

| Name | Required | Demo values | Description |
| --- | --- | --- | --- |
| buildingId | No | terminal-2 | Stable building identifier. Defaults to terminal-2. |
| floorId | No | floor-1, floor-2 | Stable floor identifier. Defaults to floor-1. |

## Successful response

HTTP 200. The response follows floorPlanMockSchema and contains:

- schemaVersion and demo
- buildingId and floorId
- currency
- photos, including image URL, alternative text, author, source, and license
- photoByZoning for a demo fallback image
- `spaces`, an array keyed in the client by each entry's internal `spaceId`

Floor 1 returns fixture rows from data/seed/floor-plan-insights.json. Floor 2 returns the shared demo photo catalog and spaces: []. It does not inherit Floor 1 revenue or lease data.

Each space insight can contain photoId, monthly revenue rows, a nullable utility layout with systems and normalized diagram routes, and lease-history rows with contract dates and monthly rent.

## Error response

HTTP 404 for unsupported locations, with a structured error object containing FLOOR_NOT_FOUND and a human-readable message.

## Production contract

Recommended route after moving to Express:

GET /api/v1/buildings/{buildingId}/floors/{floorId}/space-insights

Support pagination or filters if a floor contains many spaces. Return stable database IDs and use explicit relationships between spaces, occupants, media, utilities, revenue periods, and leases. Revenue and lease access should require an authorized role.

## Mock data ownership

The endpoint validates and returns the static insights fixture. Local draft edits and contracts remain in browser storage. Contract-history views can join fixture leases to their original internal space IDs, including spaces retained in Merge / Split snapshots. [Space operations and signing history](space-operations.md)
