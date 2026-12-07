# Changelog

Notable project changes are recorded here. Dates are left as TODO until releases are made.

## [0.1.0](https://github.com/blocksmith-forge/blocksmith-forge-Backend/compare/blocksmith-forge-backend-v0.1.0...blocksmith-forge-backend-v0.1.0) (2026-12-07)


### Features

* **api:** harden API and database operations ([4373457](https://github.com/blocksmith-forge/blocksmith-forge-Backend/commit/4373457bd4eff0714ae917f047dd14ef63680b3f))
* **api:** harden validation and runtime security ([6af51f4](https://github.com/blocksmith-forge/blocksmith-forge-Backend/commit/6af51f460e9effa69cf26ae9c2c822cea230ad1c))
* **demo:** add seeded Docker flow and endpoint smoke checks ([d3f1912](https://github.com/blocksmith-forge/blocksmith-forge-Backend/commit/d3f19124e376c240128ad42153b62c3809128f5b))
* **ops:** add CI, container, and API contract checks ([01a41b1](https://github.com/blocksmith-forge/blocksmith-forge-Backend/commit/01a41b155d0463ce23b662300f883273b49d4af5))


### Bug Fixes

* **dev:** allow frontend demo origin ([70e2d92](https://github.com/blocksmith-forge/blocksmith-forge-Backend/commit/70e2d922328d853e7c706c23d7f42845104c3225))

## [0.1.0] - 2026-12-07 (prepared locally; not published)

### Added

- Validated runtime configuration, HTTP request schemas, standard error envelopes,
  response security headers, CORS allowlisting, and rate limiting.
- Bounded pool pagination and `/api/v1` routes while retaining `/api` aliases.
- Bounded retry/backoff for transient Horizon account requests and a committed
  OpenAPI specification.
- Docker Compose demo data seeding and an HTTP/WebSocket smoke test.
- Nightly CI, CodeQL, Dependabot, release-please, stale issue handling, PR
  labeling, and GitHub Pages documentation.
- Documentation of contract-event indexing, ledger checkpoints, and typed
  contract client limitations.
