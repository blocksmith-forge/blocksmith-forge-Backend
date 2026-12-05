# Changelog

Notable project changes are recorded here. Dates are left as TODO until releases are made.

## Unreleased (release version/date TODO)

- Added validated environment configuration and HTTP request schemas.
- Added standard error envelopes, response security headers, CORS allowlisting, and rate limiting.
- Added bounded pool pagination and `/api/v1` routes while retaining `/api` compatibility aliases.
- Added bounded retry/backoff for transient Horizon account requests.
- Added generated OpenAPI documentation and committed API specification.
- Added Docker Compose local development and PostgreSQL integration test job.
- Documented that contract-event indexing, ledger checkpoints, and ABI-generated clients are not yet available.
