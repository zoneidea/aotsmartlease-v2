# Space changes and contract history

All routes start with `/api/mock/space-operations`. The routes use the same geometry and lineage rules as the browser editor. They are stateless. POST returns the updated plan for the caller to use in its next request. The browser editor stores its own plan and audit history locally.

## POST /merge

Send exactly one of `plan` or fixture `scenario`, 2 to 100 distinct `sourceSpaceIds`, an `actor` and a `reason`. Names and reasons are required, with a limit of 100 and 500 characters respectively. A caller working across floors can pass the other floors' active and historical codes in `reservedSpaceIds` (up to 25,000). The browser Editor reads those codes from the workspace.

```json
{
  "scenario": "before",
  "sourceSpaceIds": ["A-101", "B-102"],
  "actor": "Demo Admin",
  "reason": "Combine the adjoining kiosk and display footprint."
}
```

HTTP 200 returns `demo`, `plan`, `change`, `sourceSpaceIds` and `resultSpaceIds`. The two sample spaces share an edge and merge into `N01`. The inputs remain in `change.before` with their full geometry and commercial status. The result is an independent space in `change.after`, with a new code and ID.

The inputs must share edges and form one polygon without holes. Point contact, overlap and gaps fail validation. Rounded and Bézier edges use the same sampled footprints as the editor. Original geometry, including curve handles, stays in the snapshots.

## POST /split

Send `plan` or `scenario`, `sourceSpaceId`, `actor` and `reason`. Choose one of the following inputs.

- `restoreOriginal: true` uses the source's last matching merge snapshots. The source footprint must still match the original union.
- `pieces` accepts 2 to 100 rings of `{x, y}` points in plan coordinates. Each ring describes one piece and closes implicitly. Each ring requires 3 to 4,096 points. Both coordinates must be between −1,000,000 and +1,000,000. The pieces must cover the source with no overlap, gaps or outside area. A one-to-one footprint match to the prior merge sources restores those codes, even when the order differs. A different partition receives fresh codes for every piece.

Split supports the same optional `reservedSpaceIds` as Merge.

```json
{
  "scenario": "merged",
  "sourceSpaceId": "N01",
  "restoreOriginal": true,
  "actor": "Demo Admin",
  "reason": "Reinstate the original kiosk and display boundaries."
}
```

The response envelope matches Merge. A restoration includes `change.restoresMergeId` and returns `A-101` and `B-102`. The Editor can also split an irregular footprint with preset cells. Each cell is clipped to the source. A disconnected result in one cell becomes multiple separate spaces.

## GET or POST /space-history

GET accepts `scenario` (default `merged`) and `spaceId`. POST accepts a `plan` or `scenario` and a `spaceId`. For example, `GET /space-history?scenario=merged&spaceId=A-101` returns the complete source snapshot, lifecycle status `merged`, `currentSpaceIds: ["N01"]`, and related events with actor, timestamp, reason and the complete pre/post geometry.

An undone event remains in history with `reverted: true`; the current descendants follow applied events. Historical Space IDs remain reserved.

## GET or POST /contract-history

GET uses sample contracts by scenario. POST accepts a `plan` and `contracts` or a `scenario`. Use optional `spaceId` to search the original, intermediate, or current Space ID. Contract input records include `id`, `spaceCode`, `contractNumber`, `tenantName`, `startDate`, `endDate`, `monthlyRentThb` and `status`. Date fields can be empty for local demo records.

Each returned row contains the original `record`, `contractSpaceId`, `currentSpaceIds`, normalized `relatedSpaceIds` for searching and the history linking them. One contract may map to several current spaces. On an exact restoration the original signed code resolves to that same code again. The stored contract always keeps the code it had when signed.

## GET /fixtures

Use `scenario=before|merged|restored|resplit` to load the following examples. Custom piece coordinates and signed contracts are in [space-lineage.json](../../data/seed/space-lineage.json).

| Scenario | Visible Space IDs | Current IDs when looking up contract DEMO-LEASE-A101 |
| --- | --- | --- |
| before | A-101, B-102 | A-101 |
| merged | N01 | N01 |
| restored | A-101, B-102 | A-101 |
| resplit | N02, N03 | N02, N03 |

## Errors and storage

| Status | When it applies |
| --- | --- |
| 400 | Invalid JSON, invalid scenario or fields, missing space-history ID, or an ambiguous/missing `plan` or `scenario`. |
| 404 | Unsupported action for the HTTP method, or an unknown space in a space-history lookup. |
| 413 | The decoded POST body exceeds 2,000,000 JavaScript string characters. The handler checks this after reading the body. |
| 422 | The plan fails identity checks or the requested Merge/Split is invalid, including missing mutation inputs from the active plan. |

Errors include `demo: true` and `error.code` and `error.message`. A contract-history query with no match returns HTTP 200 and an empty `contracts` array. Omit embedded image bytes in submitted plans. Fixture and operation requests leave local plans unchanged.

Production should read and lock the relevant revision, reserve Space IDs against PostgreSQL and write the event, participants and active states in one transaction. See the [PostgreSQL schema](../database/postgresql-schema.md).
