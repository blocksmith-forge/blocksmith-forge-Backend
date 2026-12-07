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
- [x] Added a one-command Compose demo, repeat-safe database seeding, and a live smoke test for every HTTP endpoint and WebSocket.
- [x] Added CI typecheck, lint, test, integration, build, format, dependency audit, OpenAPI drift, and live smoke checks.
- [x] Added nightly scheduled CI, CodeQL, weekly npm/Actions Dependabot, release-please, stale handling, PR labeling, and CODEOWNERS.

### Documentation

- [x] Replaced the previous starting-state report with a current internal review in `AUDIT.md`.
- [x] Updated README with CI/license/release badges, architecture, four-command quick start, route table, known limitations, and TODO deployment URL.
- [x] Added Security threat model table and explicit responsible disclosure TODO.
- [x] Added branch-protection recommendations, release changelog, roadmap, Pages docs/API reference, support/funding guidance, and ten issue drafts with board plan.
- [x] Added repository topic suggestions: `soroban`, `stellar`, `amm`, `defi`, `rust`.

## Verification

- `npm run format:check`: passed after OpenAPI output formatting was aligned with Prettier
- `npm run lint`: passed
- `npm run typecheck`: passed
- `npm run build`: passed
- `npm test`: 22 passed; 1 PostgreSQL integration test skipped by default
- `npm run test:integration`: 1 passed against the local PostgreSQL 17.5 Compose service
- `npm run test:coverage`: passed; 88.84% statements, 76.66% branches, 86.27% functions, 90.21% lines
- `npm run audit`: passed; 0 vulnerabilities reported
- `npm run openapi:generate` plus generated-file diff: passed; no spec drift
- Docker Compose configuration and `make demo`: passed; API image built, database seeded, and 20 HTTP/WebSocket checks passed, including expected Horizon 404s
- Secret scan: no Stellar seed or recognizable provider-token/private-key pattern in the backend working tree or reachable Git history; no real `.env` file is tracked. `.env.example` and the CI smoke step contain explicitly local/test-only mutation keys.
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

- Suggested GitHub topics: `stellar`, `defi`, `amm`, `backend`, `api`, `typescript`, `postgresql`.
- Protect the default branch by requiring passing CI and at least one review.
- Add the `security` and `docs` labels before posting drafts; currently only GitHub's default labels are present.
- Enable GitHub Pages and confirm the published documentation URL.
- Publish drafted issues and create the project board according to `issues/PROJECT_BOARD.md`.
- Set the repository description/topics and verify the maintainer contact/funding details.
- Push `activity-readiness`, merge after review, and confirm the new CI/CodeQL runs before publishing `v0.1.0`.

## Maintainer actions

- [ ] Deploy the backend and Soroban contract to the intended network; verify the deployer and transaction independently.
- [ ] Replace deployment/service address TODOs only with verified values.
- [ ] Record the product demo and capture README screenshots/GIF; the API smoke test is not a recorded product demo.
- [ ] Post the issue drafts and populate the planned project board.
- [ ] Enable required-review/status-check branch protection and required Pages/Actions repository settings.
- [ ] Set and verify repository description/topics and add the requested `security` and `docs` labels.
- [ ] Publish the prepared `v0.1.0` release after merge and passing remote CI.
