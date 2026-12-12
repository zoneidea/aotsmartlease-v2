# Project notes

This repository is a demo commercial workspace. Preserve the DEMO DATA labeling and browser-local persistence. Keep the editor usable with its seed data when no image has been uploaded. Run lint, typecheck, unit tests and build after changes.

## Documentation is part of every change

- Every addition, fix, behavior change, removal, or configuration change must update the relevant documentation under `docs/` in the same change. Create a document and link it from [the documentation index](docs/README.md) when no existing document covers it.
- Update the user guide or feature inventory for workflow changes. For API, mock data, or storage changes, update the endpoint contract, examples, relevant fixtures, and data model documentation. For database schema changes, keep the Markdown DDL and executable SQL in sync.
- Update [the project change log](docs/CHANGELOG.md) for every change, including maintenance and documentation-only changes. State what changed and what was verified. Keep implemented behavior distinct from proposed work.
- Check affected links, commands, and examples against the project before marking the change complete.
