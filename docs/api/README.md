# Mock API inventory

## Purpose

The Next.js route handlers under `/api/mock` serve fixtures or calculate responses from a submitted plan. They are stateless. Local Save, Publish, and commercial edits are browser operations.

## HTTP endpoint inventory

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | /api/mock/floor-plans/{buildingId}/{floorId} | Returns the demo floor plan for a supported building and floor. Terminal 2 Floor 2 is an empty editable plan. |
| GET | /api/mock/floor-plan/spaces?buildingId=terminal-2&floorId=floor-1 | Returns fixture-backed storefront insights. Floor 2 returns the shared photo catalog and an empty spaces array. |
| POST | /api/mock/space-operations/merge | Simulates an edge-adjacent merge and returns the resulting document and event. |
| POST | /api/mock/space-operations/split | Simulates a custom split or restores the previous merge's source footprints. |
| GET, POST | /api/mock/space-operations/space-history | Resolves a space code to its status, current descendants, and events. |
| GET, POST | /api/mock/space-operations/contract-history | Queries signing IDs, current descendants, and related events. |
| GET | /api/mock/space-operations/fixtures | Loads the before, merged, restored, or resplit sample plan and contracts. |
| GET, POST | /api/mock/commercial/tenants | Tenant directory from seed records or a submitted local workspace. |
| GET, POST | /api/mock/commercial/reports | Lease estimates, sample revenue trend, floor occupancy, expiry exposure, and contract history. |
| POST | /api/mock/commercial/tenant-change | Validates a tenant save or removal and returns the change for local persistence. |

See [floor plans by location](floor-plan-by-location.md), [storefront insights](floor-plan-spaces.md), [space operations and history](space-operations.md), and the [commercial workspace API](commercial-workspace.md).

## Browser-local demo services

These features currently use browser storage or local calculations. They are not HTTP endpoints yet.

| Feature | Current implementation | Data location |
| --- | --- | --- |
| Floor plan editing | editorRepository | Location-keyed localStorage and IndexedDB backgrounds |
| Tenant directory and leases | commercialDemo | localStorage |
| Admin settings and demo users | commercialDemo | localStorage |
| Merge/Split in the Editor | Shared geometry and lineage functions | Plan snapshots in localStorage |
| Reports and tenant projections | Stateless HTTP calculations over submitted plans and tenant records | API response; source data remains browser-local |
| Shop logos | Resized WebP data embedded in the tenant record | localStorage |
| Uploaded plan backgrounds | Background repository | IndexedDB |

The real API inventory should add versioned Express routes for plans, spaces, tenants, leases, reports, admin settings, and media uploads before replacing these demo services. Suggested production routes and database mappings are described in [../database/postgresql-schema.md](../database/postgresql-schema.md) and [../architecture/mock-to-production.md](../architecture/mock-to-production.md).

## Shared conventions

- Insights and space-operation responses include `demo: true`. The plan lookup returns a plan document directly.
- IDs in the existing seeded floor plan are stable demo strings. Production database rows should use UUIDs and retain source codes in separate fields.
- Unknown demo locations return HTTP 404 with a structured error containing code and message.
- Request validation and response parsing use Zod schemas.
- The browser uses same-origin /api/mock routes. A future real API should use a configurable API base URL and /api/v1.
- Do not cache writes in the browser as if they had reached the server. The Editor's Save action continues to mean saved locally.

## Production API rollout checklist

When changing an API or its persisted data, update the endpoint contract, the matching fixtures and the PostgreSQL schema documentation in the same change. Keep the Markdown DDL and its executable SQL copy in sync.

1. Implement the versioned Express contracts and PostgreSQL transactions.
2. Add authentication, role checks, request IDs, structured logging, rate limits, and audit events at the API boundary.
3. Move image and document bytes to private object storage and keep object keys in PostgreSQL.
4. Replace mock clients one domain at a time. Keep the local adapter available for demo mode.
5. Run contract tests against both mock and production implementations.
