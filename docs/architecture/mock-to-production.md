# Mock API to production architecture

## Current application

Next.js App Router hosts both application pages and mock route handlers. The UI uses React and TypeScript. Konva renders the 2D Editor and SVG renders the Viewer. Zustand holds the Editor's current state. Zod validates plan documents, browser records, and HTTP payloads.

| Source area | Responsibility |
| --- | --- |
| `src/app`, `src/features`, `src/components` | Routes, workflow components, and shared workspace navigation |
| `src/stores`, `src/hooks` | Editor actions and async reads for plans, tenants, admin settings, and insights |
| `src/repositories`, `src/services` | Plan and background persistence, PDF/image import, and portable JSON export |
| `src/lib` | Geometry, space identity and lineage, contract queries, seed data, and validation |
| `src/app/api/mock`, `data/seed` | Plan lookup, storefront insights, space operations, and commercial workspace mocks |
| `public`, `scripts`, `tests` | Bundled assets, development scripts, and Playwright tests |

The Editor and Viewer load the saved plan for the selected location, then try the mock lookup and a local seed or blank fallback. Geometry and commercial records remain in localStorage, and plan backgrounds use IndexedDB. The Editor and the mock space-operation routes share the geometry and lineage functions. POST returns a calculated plan and event to the caller. The browser saves its own plan and history. Reports combine saved plans, local tenant records, and available sample lease history. [Data model](../JSON_SCHEMA.md) · [Mock API inventory](../api/README.md)

Tenants and Reports use the commercial client adapter. It submits a browser workspace snapshot to a stateless mock, and applies validated tenant changes to local storage. Changing transport and persistence for the production API starts at this adapter. [Commercial mock routes](../api/commercial-workspace.md)

## Target in the supplied infrastructure diagram

The diagram describes a split deployment.

| Diagram component | Intended responsibility |
| --- | --- |
| DNS, HTTPS load balancer, WAF | TLS termination, edge protection, routing |
| Kubernetes Gateway | Route / to static frontend and /api/* to API deployment |
| React and TypeScript with NGINX | Serve the compiled client application |
| Node.js and Express | Versioned application and admin APIs, authentication, RBAC |
| PostgreSQL with PgBouncer | Business data, transactions, audit events, point-in-time recovery |
| Redis cache | Short-lived reads, rate limits, sessions where approved |
| Optional Redis queue and worker | Background exports, document processing, other retryable work |
| Private object storage | Plan images, tenant logos, contracts, and report files |

For the proposed split, move server route handlers and dynamic route data to the API or provide a compatible runtime. The current Next.js build contains dynamic routes and uses `next start` to serve them. Serving the entire build from static NGINX would require an application change. Keep credentials and database access on the server side.

## Recommended API domains

- Buildings, floors, and versioned floor plans
- Spaces, facilities, and map features
- Transactional Merge / Split, lifecycle state, and space history
- Tenants, leases, and contract documents
- Floor plan insights, revenue, and utilities
- Admin users, roles, settings, and audit history
- Media metadata and upload/download authorization
- Reports and export jobs
- Indoor navigation data and localization anchors when the floor has surveyed coordinates and verified connections

Use /api/v1 for the production API. Keep mock behavior under /api/mock or behind an explicit mock adapter. Preserve the response validation schemas while changing the transport.

The current floor plan can label facilities such as lifts and stairs. Those annotations and the Editor's display scale do not establish surveyed navigation coordinates or a routing graph. The PostgreSQL model includes future graph, node, edge, and localization-anchor tables. [PostgreSQL schema](../database/postgresql-schema.md)

## Data and reliability boundaries

- Store normalized business records and JSONB geometry/configuration in PostgreSQL.
- Store large image, PDF, logo, and contract bytes in private object storage. Save object keys and metadata in PostgreSQL.
- Use Redis only for data that can be rebuilt or expires. PostgreSQL remains the system of record.
- Make multi-record edits transactional. Write audit records in the same transaction as sensitive changes.
- Reserve Space IDs globally, including retired identities. Persist Merge / Split snapshots and keep each lease's signing reference immutable. Resolve current descendants from ordered events.
- Publish immutable floor plan revisions and let viewers request a published revision.
- Add optimistic concurrency using revision numbers or ETags to prevent one editor overwriting another.
- Use a queue for long-running report/PDF jobs only when their latency justifies it. Jobs need idempotency, retries, and visible failure states.
- Do not store live device trails by default. If later required, define user consent, purpose, retention, and access policies first.

## Kubernetes and operations work required before production

- Container images and health/readiness endpoints for the API and optional worker
- Kubernetes Deployments, Services, Gateway/Ingress routes, resource requests, probes, and autoscaling
- Secret management for database credentials, object-storage credentials, and signing keys
- PostgreSQL connection limits coordinated with PgBouncer pool settings
- Backup and restore drills, PITR retention, and a tested recovery procedure
- Redis persistence/eviction policy chosen for its cache or queue role
- Centralized logs, traces, metrics, alert thresholds, and request correlation IDs
- CI checks, image scanning, migrations with rollback strategy, and staged deployment

The supplied diagram is a target design. Its infrastructure, PostgreSQL schema, Redis, WAF, and Kubernetes resources are not provisioned by this repository.
