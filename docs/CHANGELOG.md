# Project change log

Dates use Asia/Bangkok time. Add an entry for each project change, with links to the affected documentation and the checks performed.

## 2026-12-12 · Admin sidebar width

- Widened Configuration Modules to 250 px in the two-column layout to match the Floor Plan Editor's desktop sidebar. [Administration](ADMIN.md)
- Passed lint, type checking, production build, and 25 unit tests. Verified the 250 px sidebar in Edge at 1280 px and 960 px, with the mobile sidebar above the content at 390 px.

## 2026-12-12 · Administration and master data

- Added the role matrix, demo account access controls, editable zone colors, expiry rules, and the terminal/building/floor registry. Connected master data to the Editor, Viewer and commercial pages. [Administration](ADMIN.md)
- Added the browser-local audit trail for saved administration, plan and tenant changes and documented the production data model. [PostgreSQL schema](database/postgresql-schema.md)
- Passed lint, type checking, production build, 25 unit tests, and 40 Playwright tests. Verified demo role assignment and user access, zone deletion protection and Editor colors, alert and registry integration with the Viewer, and audit entries. Checked the Admin layout in Edge on desktop and mobile and verified that the SQL and Markdown DDL match.

## 2026-12-12 · Tenant directory floor filter

- Added a Floor selector beside Terminal. The directory uses the loaded plans to determine the floor options and scopes the KPI cards, lease list, CSV, and new lease choices to the selected location. [Features](README_FEATURES.md)
- Passed lint, type checking, production build, 25 unit tests, and 8 commercial browser tests. Verified the Floor 2 table, KPI count, CSV export, and reset when changing terminals.

## 2026-12-12 · Tenant directory spacing and filters

- Separated search from the expiry and zoning controls, moved the contract status filter to the Status column, and increased spacing and type size across the KPIs, tenant rows and selected lease panel. [Features](README_FEATURES.md)
- Passed lint, type checking, production build, 25 unit tests, and 8 commercial browser tests. Checked search, zoning and status filtering, and measured the layout at 990 px and 390 px in Edge.

## 2026-12-12 · Tenant directory layout and demo storefronts

- Updated the tenant directory KPIs, expiry filters, and side panel using the supplied reference. Added links to the selected space detail and map, and kept local lease and logo editing. [Features](README_FEATURES.md)
- Exposed mock storefront URLs with credits and lease-specific sample billing and compliance data. Added corresponding PostgreSQL documentation and DDL. [Mock API](api/commercial-workspace.md) · [Database](database/postgresql-schema.md)
- Passed lint, type checking, production build, 25 unit tests, and 8 commercial browser tests. Verified storefront loading, selection on the floor plan, and desktop and mobile layouts in Edge. Checked that the Markdown DDL matches the SQL file.

## 2026-12-12 · Report toolbar sizing

- Aligned the Report & Analytics header, page bar, export and table controls with the shared workspace styles. Moved report section links just below the page bar so the report actions can fit alongside the period selector. [Features](README_FEATURES.md)
- Passed lint, type checking, 25 unit tests, production build, and 7 commercial browser tests. Compared the report and tenant toolbars in Edge at 390, 871, and 1440 pixels.

## 2026-12-12 · Report dashboard and header color

- Set the shared sticky header to solid `#03a9f4`. Updated the report layout, revenue chart, zoning comparison, occupancy table, expiry panels and detail table to follow the supplied dashboard reference. [Features](README_FEATURES.md)
- Added monthly billing samples and a target, nonoverlapping expiry bands, and optional lease minimum guarantee rates. Reflected the rate in mock payloads, the report detail and CSV, and the [PostgreSQL schema](database/postgresql-schema.md). [Mock API](api/commercial-workspace.md)
- Passed lint, type checking, 25 unit tests, and production build. All 36 browser regression tests passed, and all 7 commercial cases passed again on the final compact layout. Checked the solid header and dashboard in Edge at 390, 871, and 1440 pixels. Verified that the documented DDL and SQL file match.

## 2026-12-12 · Commercial workspace refresh

- Refreshed Tenants and Reports using the supplied HTML as visual references. Added shared cyan styling and sticky header and navigation on all pages.
- Added commercial mock routes for directory, analytics, and validated tenant changes. Browser-local data remains the source for demo changes. Documented the endpoint contracts and PostgreSQL projections. [Commercial API](api/commercial-workspace.md)
- Verified lint and type checking through the production build, 25 unit tests, and all 36 Playwright cases. Reviewed desktop previews and confirmed the header and menu remain visible on mobile while scrolling Tenants and Reports. The Markdown DDL matches the SQL file.

## 2026-12-12 · Documentation baseline

- Added a repository rule requiring affected documentation and this log to be updated with every change.
- Reviewed application routes, Editor and Viewer workflows, browser persistence, dependency and test configuration, mock contracts, fixtures, and the proposed PostgreSQL model.
- Updated the documentation to distinguish current demo behavior from production design. Added a documentation index and a development guide. [Documentation index](README.md)
- Verified repository links, JSON request examples, and equality of the Markdown DDL and executable SQL. Lint, typecheck, production build, and all 25 unit tests passed. PostgreSQL execution and a new browser-suite run were outside this documentation refresh.

## Existing functionality at the baseline

- The Editor and Viewer support independent drafts by building and floor, including Terminal 2 Floor 1 seed data and an empty Floor 2. Space codes are unique across the browser workspace.
- Merge / Split retains source and result footprints. The report and history views show signing codes and current descendants, and the mock API exposes restoration and new-split scenarios. [Feature inventory](README_FEATURES.md) · [Mock API inventory](api/README.md)
- The preceding implementation run recorded 25 unit tests and 34 Playwright tests passing. The PostgreSQL DDL is a proposed baseline awaiting validation on a database instance.
