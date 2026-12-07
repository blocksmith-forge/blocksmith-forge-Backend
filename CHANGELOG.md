# Changelog

Notable project changes are recorded here. Dates are left as TODO until releases are made.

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
