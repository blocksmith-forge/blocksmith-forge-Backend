# Review Checklist

## Changes in this branch

### API/security logic

- [x] Added validated runtime configuration and production-required database/auth/CORS values.
- [x] Applied strict Zod validation and Fastify JSON schemas to route inputs.
- [x] Added Helmet security headers, CORS origin allowlisting, and global rate limiting.
- [x] Standardized error responses with stable codes/request IDs and no stack traces.
- [x] Redacted authorization/cookie headers in structured request logs.
- [x] Added constant-time shared bearer-key comparison.
- [x] Added bounded pool pagination and `/api/v1` routes; retained `/api` aliases.
- [x] Added checksum validation and bounded retry/backoff for transient Horizon account requests.
- [x] Corrected the production TypeScript output layout so `start` targets `dist/start.js`.

### Tests, tooling, and operations

- [x] Added a real PostgreSQL integration test and CI PostgreSQL service.
- [x] Added OpenAPI generation, committed JSON spec, and CI drift check.
- [x] Added Dockerfile, Compose local stack, and Docker build ignore rules.
- [x] Added a k6 scenario and load-test notes without claiming measurements.
- [x] Added CI typecheck, lint, test, integration, build, format, dependency audit, and OpenAPI checks.

### Documentation

- [x] Replaced the previous starting-state report with a current internal review in `AUDIT.md`.
- [x] Updated README with architecture, route table, quick start, known limitations, and TODO deployment URL.
- [x] Added Security threat model table and explicit responsible disclosure TODO.
- [x] Added branch-protection recommendations and updated changelog/architecture/API reference.
- [x] Added repository topic suggestions: `soroban`, `stellar`, `amm`, `defi`, `rust`.

## Verification

- `npm run format:check`: passed after OpenAPI output formatting was aligned with Prettier
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm run build`: passed
- `npm test`: 22 passed; 1 PostgreSQL integration test skipped by default
- `npm run test:integration`: 1 passed against PostgreSQL 17.5
- `npm run test:coverage`: 88.84% statements, 76.66% branches, 86.27% functions, 90.21% lines (local unit-test run)
- `npm run audit`: passed; 0 vulnerabilities reported
- `npm run openapi:generate` plus generated-file diff: generation passed; no spec drift
- Docker Compose configuration, API image build, container startup, `/health`, `/ready`, and `/openapi.json`: passed using local placeholder configuration
- Secret scan: no Stellar seed/private-key patterns in tracked working-tree files or Git history; no tracked `.env` file other than `.env.example`
- Load test: **not measured**

## Not implemented / needs external input

- [ ] Contract source repository and exact Soroban event ABI
- [ ] Target Soroban RPC endpoint, cursor semantics, finality, and reorg requirements
- [ ] Implement verified event ingestion, idempotency keys, durable ledger checkpointing, and missed-ledger recovery after protocol details are supplied
- [ ] Generate a typed contract client shared with the contracts repository
- [ ] Production backend URL, contract IDs, and demo URL
- [ ] Monitored responsible-disclosure email or URL
- [ ] Production CORS origins, database credentials, TLS settings, and mutation secret
- [ ] Migration plan for existing PostgreSQL installations
- [ ] Load-test environment and collected measurements
- [ ] Review whether caller-submitted metric writes should be removed once chain ingestion is available

## Repository settings

- Suggested GitHub topics: `soroban`, `stellar`, `amm`, `defi`, `rust`.
- Protect the default branch by requiring passing CI and at least one review.
