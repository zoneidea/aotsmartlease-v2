# Development and testing

## Local setup

Use Node.js 22.13 or a newer supported release and install from the lockfile. PDF.js sets the minimum Node version. The install runs `scripts/copy-pdf-worker.mjs` to place the PDF worker in `public/`. The demo starts without environment variables.

```powershell
npm ci
npm run dev
```

The default URL is `http://localhost:3000`. To preview a production build, run `npm run build` followed by `npm run start`.

## Verification

| Command | Coverage |
| --- | --- |
| `npm run lint` | ESLint and the Next.js rules |
| `npm run typecheck` | TypeScript, including the application and test files |
| `npm run test` | Vitest for geometry, collision, extrusion, calibration, facilities, and space lineage |
| `npm run build` | Optimized Next.js build and route generation |
| `npm run test:e2e` | Playwright browser workflows and HTTP mock contracts |

Install Microsoft Edge on the test host. Playwright uses the `msedge` channel. By default it starts the development server or reuses a server on port 3000 outside CI. Use an unused port to test a production build alongside a running development server. CI uses a single worker and starts its own server.

```powershell
npm run build
$env:PLAYWRIGHT_BASE_URL = 'http://localhost:43164'
$env:PLAYWRIGHT_SERVER_COMMAND = 'npm run start -- -p 43164'
$env:CI = '1'
npm run test:e2e
```

## Acceptance scenarios

| Workflow | Expected result |
| --- | --- |
| Switch Terminal 2 floors | Floor 1 retains its seed or saved draft. Floor 2 opens blank on first use and retains its own shapes and image after a save. |
| Reuse Space ID | With an ID present on another floor, editing or importing it reports the conflict. Generated IDs skip active and archived codes. |
| Merge and restore | Merge sample `A-101` and `B-102` into `N01`. Restore the original footprint and confirm both original IDs return. |
| Split into new pieces | A different split yields `N02` and `N03` in the sample. The contract still records `A-101` as its signing ID and shows its current descendants. |
| Find a retired code | Search the Contract and Space History report, open the original space detail, and check the before/after IDs, reason, and retained contract. |
| Commercial workspace | Check the tenant directory and report against the mock responses, save a lease and reload it, and scroll a long page at a narrow viewport. Both header and navigation stay visible. |

The Merge / Split scenarios are also available without changing a local plan. [Mock API examples](api/space-operations.md)
