# Internal Review: Backend Readiness

## Scope and limitations

This is a repository-level engineering review, not an independent security audit,
penetration test, or review of Soroban contract code. It describes the backend
working tree on 2026-12-07. Findings below are current limitations, not a claim
that the service is production-ready.

The backend is a TypeScript/Fastify API with PostgreSQL storage and public
Stellar Horizon account lookup. The contract repository is separate; verified
contract-event ingestion and an ABI-generated client are not implemented here.

## Architecture

```mermaid
flowchart LR
    Client[Frontend / operator] -->|REST, WebSocket| API[Fastify API]
    API -->|bounded parameterized queries| DB[(PostgreSQL)]
    API -->|validated account lookup + retry| Horizon[Stellar Horizon]
    Horizon --> Stellar[Stellar network]
```

- `src/start.ts` validates runtime configuration, initializes PostgreSQL, and
  starts the HTTP listener.
- `src/index.ts` registers health, readiness, versioned REST, compatibility
  alias, OpenAPI, and WebSocket routes.
- `src/db.ts` implements parameterized pool/volume queries and bounded pool
  pagination.
- `scripts/seed-demo.js` seeds a local demo pool; `scripts/smoke-test.js` checks
  every registered HTTP endpoint and the WebSocket welcome event.
- CI includes a PostgreSQL service, API smoke test, dependency audit, and
  OpenAPI drift check.

## Current findings

### High

1. **Metric provenance is not on-chain verified.** Authenticated
   `POST /api/v1/swaps/record` and pool-update calls accept caller-submitted
   values. They do not verify transactions or contract events and must not be
   presented as authoritative chain-derived metrics.
2. **There is no event ingestion/recovery pipeline.** Durable ledger cursors,
   event idempotency, missed-ledger replay, and reorg correction are not
   implemented. They depend on an agreed Soroban ABI, RPC source, and finality
   policy.
3. **Database schema changes are not versioned.** Runtime
   `CREATE TABLE IF NOT EXISTS` initializes missing tables but does not migrate
   existing schemas or provide rollback.

### Medium

4. **Horizon has bounded retries but no explicit application deadline or
   operational metrics.** Upstream latency and outage behavior need additional
   controls before production deployment.
5. **WebSocket delivery is process-local.** Events are not durable, replayable,
   or shared across replicas.
6. **Numeric API values are limited to JavaScript safe integers.** Larger
   protocol-sized values need a deliberate string/bigint contract.
7. **Mutation authorization uses one shared bearer key.** It does not provide
   operator identity, roles, or per-action attribution.
8. **Readiness covers PostgreSQL only.** It does not express Horizon health or
   indexer progress; no indexer currently exists.
9. **Database integration coverage is limited.** A PostgreSQL integration test
   covers create/page/update/swap behavior, but schema migration compatibility
   and rollback of existing installations are not verified.
10. **No load measurements have been collected.** The k6 scenario is available,
    but throughput/latency claims remain TODO until measured in a defined
    environment.
11. **No generated shared contract client is available.** The backend does not
    yet consume a versioned ABI/client package from the contract repository.

### Low

12. **Deployment facts remain TODO.** No production service URL, contract IDs,
    or deployment transactions are claimed.
13. **The responsible-disclosure contact is TODO.** `SECURITY.md` needs a
    maintainer-verified, monitored private reporting channel.
14. **Repository operations require maintainer setup.** Branch protection,
    GitHub Pages settings, repository topics, requested issue labels, and
    publication of drafted issues are not changed by local source commits.

## Implemented controls

- Validated runtime settings, strict route input schemas, bounded pagination,
  stable error envelopes, response security headers, CORS allowlisting, and
  rate limiting.
- Constant-time bearer-key comparison, sensitive-header log redaction, SQL
  parameterization, and database non-negative constraints.
- Bounded retry for transient Horizon requests and Stellar public-key checksum
  validation.
- `/health`, PostgreSQL-backed `/ready`, generated OpenAPI, and compatibility
  aliases for existing `/api` consumers.
- CI, CodeQL, weekly Dependabot, release-please, stale issue handling, and PR
  labeler configuration.

## Local verification

On 2026-12-07, the following local checks passed in this working tree:

- `npm run format:check`, `npm run lint`, `npm run typecheck`, and `npm run build`.
- `npm test`: 22 passed; one PostgreSQL integration test skipped by default.
- `npm run test:integration`: one passed against local PostgreSQL 17.
- `npm run test:coverage`: 88.84% statements, 76.66% branches, 86.27% functions,
  and 90.21% lines.
- `npm run audit`: zero reported vulnerabilities.
- `npm run openapi:generate` followed by a no-diff check.
- `make demo`: image built, local database seeded, and 20 HTTP/WebSocket checks
  passed. The valid random Stellar account lookups returned the expected 404.
- Repository working tree and reachable Git history secret scan: no Stellar
  secret-key or recognized provider-token/private-key pattern found; no
  non-example `.env` file found. Example/test-only API keys are not credentials.

These are local results. They do not establish remote branch CI status,
production availability, on-chain correctness, load capacity, or audit
coverage. Remote CI remains unverified for this branch until it can be pushed.

## Required follow-up

- Agree on ABI, RPC, finality, and recovery requirements before implementing
  verified event ingestion or a shared client.
- Choose and test a versioned migration and rollback strategy.
- Set production CORS, database credentials/TLS, mutation key, and Horizon
  timeout/observability settings through the deployment environment.
- Publish verified service/contract addresses and a monitored disclosure
  contact only after maintainers supply them.
- Run the documented load test in a defined target-like environment; do not
  convert demo or CI timings into production claims.
