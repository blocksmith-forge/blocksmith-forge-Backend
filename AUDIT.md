# Internal Review: Backend Readiness

## Scope

This internal review describes the repository state at the start of the `review-readiness` work. The repository is a TypeScript/Fastify API with PostgreSQL storage and Stellar Horizon account lookup. It contains no Soroban/Rust contract sources, contract ABI, ledger event indexer, deployment manifest, OpenAPI specification, Docker configuration, or integration test against a real PostgreSQL service.

The review is based on the complete tracked source, tests, configuration, CI, and documentation. It is not an independent security audit or an audit of on-chain contracts.

## Architecture

```mermaid
flowchart LR
    Client[HTTP / WebSocket client] --> API[Fastify process]
    API --> DB[(PostgreSQL)]
    API --> Horizon[Stellar Horizon]
    Horizon --> Stellar[Stellar network]
```

- `src/start.ts` parses environment values and starts the listener.
- `src/index.ts` builds the Fastify application and registers REST/WebSocket routes.
- `src/db.ts` initializes PostgreSQL tables and implements pool/volume queries.
- Mutations are currently made through authenticated API requests; no event watcher feeds the database from contract events.
- Tests use mocked PostgreSQL and Horizon dependencies; no live integration database is configured in CI.

## Findings ranked by severity

### High

1. **The service is not an on-chain indexer.** `POST /api/swaps/record` trusts caller-supplied values and does not verify transaction hashes, contract events, ledger sequence, or finality. Pool updates are similarly caller supplied. This is a material provenance and integrity limitation for a DeFi metrics service.
2. **No ledger cursor, event idempotency, or missed-ledger recovery exists.** The current data model cannot resume a Soroban event stream or detect/reconcile reorgs. Correct event ingestion requires the actual contract event ABI and chain RPC contract; neither is included in this repository.
3. **Input validation is handwritten and partial.** Two mutation bodies have manual checks, but there are no declarative route schemas for all params/query/body values, and no schema validation for list pagination because pagination does not exist.
4. **No pagination for pool listing.** `getAllPools()` executes an unbounded query, which can consume increasing database and API memory as data grows.
5. **Error response formats are inconsistent.** Not-found and unauthorized responses differ from Fastify validation/CORS/internal errors. CORS denial currently returns an internal-server-error response.
6. **Application-level response headers are incomplete.** CORS is allowlisted and rate limiting is installed, but security headers (for example CSP/frame/referrer policy) are not configured.
7. **RPC requests have no retry/backoff policy.** Horizon errors are converted to 404 only for one response shape; transient upstream errors immediately fail and may be difficult to distinguish from permanent errors.
8. **Database setup is not migration-based.** `CREATE TABLE IF NOT EXISTS` does not evolve existing tables to newer constraints/columns and is executed at runtime with the application database role.

### Medium

9. **Configuration validation happens after the database module reads environment variables.** The database pool is constructed at module load with raw values, before `start.ts` parses and validates the whole environment.
10. **Startup errors use `console.error(error)`.** This bypasses structured logging and can print stack details to process logs.
11. **Horizon account validation checks only the public-key shape.** It does not validate the Stellar StrKey checksum before making the upstream request.
12. **No timeout/retry observability for upstream requests.** There are no metrics, tracing, or explicit resilience controls for Horizon latency/outage.
13. **WebSocket support is process-local.** Broadcasts are not durable and do not propagate between replicas; the API does not replay missed updates.
14. **Existing tests are mocks, not database integration tests.** SQL behavior, constraints, transaction rollback, and compatibility with an existing PostgreSQL schema are unverified.
15. **No load-test script or measured load results exist.**
16. **No OpenAPI schema is generated or committed.** API request/response definitions are documented only in prose.
17. **No shared typed contract client exists.** There is no Soroban contract repository, contract ABI, or client package available in this checkout, so a client cannot safely be generated here.
18. **Numeric amounts use JavaScript `number`.** Input checks constrain values to safe integers, but the service cannot represent larger protocol-sized integer values.
19. **The shared-key authentication model is coarse.** A single API mutation key does not identify individual operators or provide roles, rotation metadata, or audit attribution.
20. **Readiness covers PostgreSQL only.** It does not represent Horizon availability or whether any indexer is caught up.

### Low

21. **Route paths are not versioned.** Existing endpoints are under `/api/...` without a `/v1` namespace.
22. **Deployment and local development instructions are incomplete.** No Dockerfile, Compose stack, or one-command local environment is present.
23. **README lacks a complete endpoint table and known-limitations section.** It includes a coverage badge derived from an earlier local run, not a CI-published coverage result.
24. **Responsible disclosure contact is not explicit.** The current policy points to an organization profile rather than a named security address.

## Existing validation baseline

Commands executed before changes on `review-readiness`:

- `npm run build`: passed.
- `npm test`: passed, 19 tests.
- `npm run audit`: passed with no reported vulnerabilities.

These are local results for this checkout, not a claim about a remote CI run or a real PostgreSQL deployment.

## Required follow-up

- Obtain the contract repository, event ABI, target Soroban RPC endpoint, deployment configuration, and finality/reorg requirements before implementing an event indexer or generated contract client.
- Decide schema migration strategy for existing deployments.
- Provide production backend URL, contract IDs, and responsible disclosure contact before release.
- Run real PostgreSQL integration and load tests in the target deployment environment before making performance or reliability claims.
