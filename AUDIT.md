# Production Readiness Audit

## Scope and methodology

This is an audit of the repository as it existed at the start of the review. It covers the complete source inventory: `src/index.ts`, `src/db.ts`, configuration, dependencies, build scripts, and existing documentation. No smart-contract source or test suite was present.

## Executive summary

Blocksmith Forge Backend is an off-chain Node.js/TypeScript metrics API for the Blocksmith Forge DeFi ecosystem. It uses Fastify, PostgreSQL, and the Stellar SDK/Horizon. The repository is **not currently production-ready**: the baseline TypeScript build fails, there are no tests, database updates allow arbitrary SQL identifiers, mutation endpoints are unauthenticated, CORS is open, numeric values can overflow or lose precision, startup is coupled to process exit, and dependencies contain reported vulnerabilities.

## Project stack

- Runtime: Node.js
- Language: TypeScript 5.5 with strict compiler settings
- HTTP/WebSocket: Fastify 5, `@fastify/cors`, `@fastify/websocket`
- Database: PostgreSQL through `pg`
- Blockchain data: Stellar SDK 13/Horizon
- Test framework: Jest 29 (configured in `package.json`, but no tests exist)
- Build: `tsc`
- Package manager: npm
- Container/deployment automation: none
- Smart contracts: none present

## Architecture

```mermaid
flowchart LR
    Client[HTTP / WebSocket client] --> API[Fastify API]
    API --> DB[(PostgreSQL)]
    API --> Horizon[Stellar Horizon]
    Horizon --> Stellar[Stellar network]
```

The application is a single-process server in `src/index.ts` backed by module-level PostgreSQL pool helpers in `src/db.ts`. It exposes read endpoints for pool/volume/account data, an unauthenticated pool-update endpoint, and an unauthenticated swap-recording endpoint. WebSocket clients receive in-process broadcast events.

## Findings ranked by severity

### Critical

1. **Baseline build is broken**
   - `npm run build` fails because `Fastify` namespace typing is unresolved, route callback parameters are implicit `any`, and Horizon account methods/properties are used incorrectly.
   - Risk: source cannot produce a deployable build.

2. **Mutation endpoints have no authentication or authorization**
   - `POST /api/pools/:poolId/update` and `POST /api/swaps/record` accept arbitrary writes.
   - An unauthenticated caller can corrupt pool metrics or volume totals.
   - Access control and signing/identity requirements are unspecified.

3. **Arbitrary object keys become SQL identifiers**
   - `updatePool()` concatenates every key from the request body directly into `SET ...`.
   - This enables SQL injection, schema tampering attempts, type confusion, and unintended column updates.

4. **No smart-contract verification surface**
   - The repository contains no smart contracts, contract build configuration, deployed-address record, or contract integration tests.
   - Reviewers cannot verify on-chain behavior from this repository.

### High

5. **Unsafe number handling**
   - API amounts and reserves use JavaScript `number`, while PostgreSQL stores `BIGINT`.
   - Values above `2^53 - 1` lose precision.
   - Negative swaps, swaps of `NaN`/Infinity, overflow, and non-finite values are not validated.

6. **Insecure CORS**
   - CORS is configured with `origin: '*'`, allowing any origin to call the API.
   - Risk is especially severe while mutation endpoints remain unauthenticated.

7. **Database credentials have insecure defaults**
   - `DB_PASSWORD` defaults to `postgres` and database configuration has no startup validation.
   - Production misconfiguration can silently target localhost or weak credentials.

8. **No trust boundary for Horizon account data**
   - Account lookup is accepted as an arbitrary path parameter and passed to Horizon.
   - Errors other than not-found are collapsed to 404, hiding network/configuration failures.

9. **No lifecycle or graceful shutdown**
   - The server is started unconditionally on import.
   - There is no Fastify close hook or PostgreSQL pool shutdown behavior.
   - Importing the module for tests or embedding it is not safe.

10. **No atomic 24-hour/7-day rolling windows**

- `volume_24h` and `volume_7d` are never expired or recalculated.
- The fields become all-time totals and remain misleading permanently.

### Medium

11. **No input schemas**

- Fastify routes have no request JSON schemas or bounds.
- Malformed bodies and pool/account IDs can cause runtime or database errors.

12. **Pool updates do not verify pool existence**

- `updatePool()` returns `undefined`; the route broadcasts and returns it instead of a 404.

13. **Swap recording ignores `amountOut`**

- The public route declares `amountOut` but records only `amountIn`.
- Business intent is inconsistent and potentially misleading.

14. **Swap endpoint does not verify pool existence**

- A swap can create volume metrics for a pool that has no pool row.

15. **Database records may be inconsistent**

- Pool and volume updates are independent operations.
- There are no migrations, constraints for non-negative values, foreign keys, or append-only swap records.

16. **No rate limiting or abuse protection**

- Public read/write and WebSocket endpoints have no throttling or connection controls.

17. **No error-response contract or observability**

- Many runtime failures become generic Fastify responses.
- Logs contain basic console output and startup logs instead of structured, correlation-aware logging.

18. **WebSocket implementation is incomplete**

- Incoming messages are parsed but discarded.
- `fastify.websocketServer.clients` is cast heavily and has no room or heartbeat handling.
- Broadcast client payload validation and backpressure are absent.

19. **Dependency and lockfile hygiene**

- `package-lock.json` and build output exist locally, but `package-lock.json` is ignored.
- Dependencies use caret ranges and only broad TypeScript/Node version expectations.
- Baseline `npm install` reported 20 vulnerabilities (18 moderate, 2 high).

20. **Secret/configuration leaks**

- `.env.example` contains credential-shaped values.
- No validation prevents `DB_PASSWORD=postgres` in production.
- `HORIZON_URL` is not validated.

### Low

21. **Incomplete database API exports**

- `createPool`, `createVolumeMetrics`, `closePool`, and `getPool` are exported but not fully exercised or documented.
- `createPool` does not validate required fields.

22. **Naming and implementation inconsistency**

- Database rows use snake_case; API contracts use camelCase inconsistently.
- Several unused imports/functions exist.
- Many public functions and types lack documentation.

23. **README contradictions and stale claims**

- It claims in-memory storage despite PostgreSQL implementation.
- It says Prisma/Redis/TimescaleDB integration is future work without a clear architecture decision.
- It omits database setup and environment requirements.
- It does not state a coverage metric or CI status.

## Missing tests

No test files exist. Required test coverage is missing for:

- Every REST endpoint, including status codes and JSON shape
- Pool CRUD and volume metric behavior
- Invalid and missing request bodies
- SQL identifier allowlisting
- Negative, fractional, zero, overflow, and non-finite amounts
- Missing and malformed pool IDs
- Horizon account success/not-found/network failure
- WebSocket connection and broadcast behavior
- Database initialization and shutdown
- Authentication/authorization, once an identity model is defined
- Full pool/create/swap/read integration flow
- Concurrent swap recording and volume totals
- PostgreSQL transaction behavior
- Health/readiness behavior

## Missing documentation

No `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, issue templates, PR templates, contract/API reference, or CI documentation exists in the repository. The existing README is useful as a start but does not define production configuration, security boundaries, data sources, or operational behavior.

## Infrastructure gaps

- No GitHub Actions CI
- No deployment script or Makefile
- No dependency audit automation
- No test coverage reporting
- No container or process supervisor configuration
- No database migration system
- No seed/startup integration script
- No pinned Node or npm toolchain
- No deployed testnet address can be documented because no contract/address source was provided
- No release process or versioning policy

## Baseline observations

The baseline commands at audit time reported:

- `npm run build`: fails
- `npm test -- --runInBand`: fails because Jest discovers no tests
- `npm install` baseline: 20 vulnerabilities reported (18 moderate, 2 high)

These are observations, not permanent quality claims. The implementation work should update or supersede these results with repeatable verification.
