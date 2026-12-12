# Tenant and analytics mock API

These routes are stateless Next.js mocks. A GET returns seeded Terminal 2 data. A POST calculates a result from the browser's current workspace, so saved edits, lease status, and Merge / Split history are reflected. The browser supplies empty plan documents for registered floors that have yet to be drawn. Plan blocks accept custom zone names from Admin. [Administration](../ADMIN.md)

| Method and route | Returns |
| --- | --- |
| `GET /api/mock/commercial/tenants` | Seeded directory rows with location, zoning, monthly rent, days to end, photo IDs, and sample billing and compliance data. The response includes the photo catalog. |
| `POST /api/mock/commercial/tenants` | The same directory projection for the submitted workspace. |
| `GET /api/mock/commercial/reports` | Seeded commercial and lease history projections. |
| `POST /api/mock/commercial/reports` | The same projections for the submitted workspace. |
| `POST /api/mock/commercial/tenant-change` | A validated save or remove response, with the target location and optional space status change. |

## POST body

Send `workspace` with `plans` (1 to 100 plan documents), `tenants` (up to 10,000 records), and `expiryDays` (1 to 365). The browser adapter sends plan geometry and event history, but clears background bytes and embedded logos. Logos are restored from local tenant records for display.

For `tenant-change`, include `change` with one of these forms.

- `{ "action": "save", "tenant": { ... } }` uses the local tenant schema, including an ID, signing space code, names, contract status and location when applicable.
- `{ "action": "remove", "id": "tenant-id" }` refers to an existing tenant record.

A successful mutation mock returns `demo: true`, `tenant` (replacement record or null), `previousId`, `location`, and `statusChange` (internal block ID, code and new status, or null for a historical space). The mock rejects a change to the signing location, a duplicate contract number, a new lease for a space with a linked current contract, and removal of a record protected by Merge / Split history. The browser adapter applies the returned change to the saved plan and tenant records, preserving the background and logo.

## Directory image and billing fields

Both directory methods include a `photos` catalog. A row's `photoId` references the zoning sample in that catalog. Each entry includes `url`, `alt`, `author`, `sourceUrl`, `license`, and `licenseUrl`. Image URLs point to local demo assets. The directory shows the photo and its attribution for the selected lease.

`rows[].billing` is null for leases without a demo billing record. When the tenant ID and contract number match the fixture, the response supplies this projection.

```json
{
  "contractNumber": "DMK-2026-001",
  "deposit": { "status": "Paid", "months": 3 },
  "latestInvoice": { "number": "DEMO-INV-2026-11-001", "status": "Settled" },
  "fireSafetyValidUntil": "2027-11-30"
}
```

The browser uses `daysUntilEnd` for the 0–30, 31–60, and 61–90 day filters. These bands are mutually exclusive. Billing and photo fields are response projections. The submitted tenant records, report endpoint, and mutation contract retain their existing format.

## Analytics calculations

- `rent`, `area`, and `zonings` use active and expiring leases with current mapped spaces. Rent is area multiplied by the contract rate. When one lease has several current descendants, rent is counted once and assigned to the zoning of its first current descendant.
- `floors` and `spaces` summarize saved map geometry and applicable contract statuses. The detailed table and CSV default to Terminal 2 Floor 1 and can be filtered to another floor or all floors.
- `expiry` returns cumulative 30, 60, and 90 day windows with counts and estimated monthly rent. `expiryBands` returns exclusive `from`/`to` ranges of 0–30, 31–60, and 61–90 days, each with `count`, `rent`, and `leases` containing `spaceCode` and `shopName`. `asOf` is the current Bangkok calendar date.
- `trend` returns sample portfolio billing from `data/seed/commercial-report.json` when Terminal 2 Floor 1 is in the workspace. Entries contain `period` in YYYY-MM format and `amountThb`. `trendYear` identifies the reporting year, and `trendTargetThb` gives the monthly target, or null when the sample is unavailable. The period selector changes the months rendered in the chart. Billing samples are independent of the estimates calculated from leases.
- `minGuaranteeAverage` is the area-weighted mean of `tenant.minGuaranteeRate` on eligible mapped leases with a known rate, or null when no positive area has a known rate. A zero rate is valid. Lease records with no rate omit that field.
- `contracts` carries signing IDs, current IDs, and space history across the submitted floors. The separate history CSV follows the search filter.

The dashboard uses CSV export and the browser's Print / Save PDF dialog. Availability of printing depends on the browser.

## Errors and production integration

The error envelope contains `demo: true` and `error.code` / `error.message`. Unknown resources return 404, invalid requests return 400, rejected changes return 422, and decoded POST bodies longer than 2,000,000 characters return 413.

The production client integration point is `src/lib/commercialClient.ts`. Replace browser snapshots with requests against an authenticated shared workspace, and apply tenant and space changes together in a server-side transaction. Store known minimum guarantee rates with leases and source the trend and target from billing and budget data. [PostgreSQL mapping](../database/postgresql-schema.md#tenant-and-analytics-projections)
