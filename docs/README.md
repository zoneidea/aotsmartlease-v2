# DMK SmartSpace documentation

DMK SmartSpace is a Next.js demo commercial workspace. Floor plans, tenants, contracts, and settings are stored in the browser. The mock HTTP routes provide fixtures and calculate simulated space changes. Deployment infrastructure and PostgreSQL are documented as the production design.

| Guide | Look here for |
| --- | --- |
| [Project README](../README.md) | Start the demo and find its pages |
| [Feature inventory](README_FEATURES.md) | Implemented user workflows, limits, and floor coverage |
| [Administration](ADMIN.md) | Role groups, zone colors, alerts, floor registry, and audit events |
| [Development and testing](DEVELOPMENT.md) | Install, build, verify, and reproduce acceptance scenarios |
| [JSON documents and browser data](JSON_SCHEMA.md) | Plan fields, storage keys, geometry, and compatibility |
| [Mock API inventory](api/README.md) | Available methods, routes, fixtures, and request contracts |
| [Current and target architecture](architecture/mock-to-production.md) | Module responsibilities, data flows, and production integration |
| [PostgreSQL schema](database/postgresql-schema.md) | Proposed tables, application rules, and [executable DDL](database/postgresql-schema.sql) |
| [Change log](CHANGELOG.md) | Changes and their verification |

Update the affected guide and the change log as part of every project change. Link new guides here. [Repository instructions](../AGENTS.md)
