# Administration

Admin uses the sidebar to open five modules. The changes apply to the browser's demo workspace.

The Configuration Modules sidebar is 250 px wide in the two-column layout, matching the Editor's wide desktop sidebar. At 730 px and below, the sidebar spans the width above the active panel.

| Module | Behavior |
| --- | --- |
| Users & Role Groups | Add or edit users, change their role and scope, and explicitly enable or disable access. Create and rename role groups and save a permission matrix for View, Create/Edit, Approve/Publish, and Delete/Export. The demo stores these settings for a future authentication and authorization backend. |
| Zone Category Colors | Add categories and edit their fill and border colors. The Viewer uses the master palette. Changing a space's zone in the Editor copies both master colors into the plan. New shapes use the Retail master if available. Existing Editor colors are stored with their blocks. Saved spaces and Merge / Split history protect their referenced zone from deletion. |
| Alert & Expiry Colors | Add, edit, enable, disable, or delete rules. Each threshold is unique and ranges from 1 to 365 days. The Viewer shows enabled thresholds and applies the first matching threshold's color to its map marker. Email and digest channels are demo categories. Viewer filters use these rules, while Tenants and Reports retain their 30/60/90-day comparisons. |
| Terminals & Buildings | Add, rename, or remove terminals. Buildings can be assigned to a terminal and use a unique building code. Add or remove floors per building. Remove child records before removing their parent. Seeded and saved plans, even empty saved drafts, and lease records protect their locations. A used building keeps its plan lookup name when changing its code or terminal. Include an A–Z letter or digit in building and floor names for plan lookup. |
| System Audit Log | View real saved workspace changes newest first. Entries include the demo actor, UTC time shown in Bangkok time, operation, target, and available details. |

Commercial settings include the workspace name, default lease rate and contract review window. Restore defaults resets those preferences. The Browser Viewer, Editor, Tenants and Reports include registered locations. Historical and imported plans can still open using their saved building and floor.

## Storage and audit coverage

`dmk-admin-v1` holds the master lists and preferences. Existing preference records and legacy Admin, Editor and Viewer role assignments receive default master lists when loaded. `dmk-audit-v1` holds new changes from saved Admin settings, plan saves/publication/reset, saved Merge / Split changes, and lease creation, editing and removal. Uncommitted form edits and read operations do not create entries.

Roles, scopes, disabled status and audit events are local demo records. Production requires server-enforced permissions, transactional mutations with audit entries, and retention controls. Clearing browser data clears demo records. [Production schema and migration notes](database/postgresql-schema.md)
