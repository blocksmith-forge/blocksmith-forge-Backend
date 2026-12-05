# Architecture

## Runtime

The backend is a Node.js/TypeScript service using Fastify and PostgreSQL. `src/config.ts` validates environment values without logging their contents. `src/start.ts` validates startup requirements, initializes the database, and manages graceful shutdown. `src/index.ts` builds the REST/WebSocket application.

## Components

| Component                     | Responsibility                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| `src/config.ts`               | Environment schema, production requirements, CORS origins                            |
| `src/start.ts`                | Startup, database initialization, graceful shutdown                                  |
| `src/index.ts`                | Versioned routes, input validation, error envelopes, OpenAPI, HTTP security controls |
| `src/db.ts`                   | PostgreSQL pool/volume queries and bounded pool pagination                           |
| `scripts/generate-openapi.ts` | Generate the checked-in API contract                                                 |
| `test/db.integration.test.ts` | Verify database behavior against PostgreSQL                                          |
| Stellar Horizon               | Public account reads with bounded retries                                            |

## Request/data flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Fastify API
    participant P as PostgreSQL
    participant H as Stellar Horizon

    C->>A: GET /api/v1/pools?limit&offset
    A->>A: Validate query and apply rate limit
    A->>P: Parameterized bounded SELECT + count
    P-->>A: Pool page
    A-->>C: JSON page

    C->>A: GET /api/v1/accounts/:accountId
    A->>A: Validate Stellar StrKey
    A->>H: Account request with bounded retry
    H-->>A: Account data
    A-->>C: Normalized JSON

    C->>A: POST /api/v1/swaps/record
    A->>A: Bearer authentication + strict schema validation
    A->>P: Transactional counter update
    P-->>A: Commit
    A-->>C: Standard success response
    A-->>C: Process-local WebSocket broadcast
```

## Storage and trust boundaries

PostgreSQL stores pool and volume records. Numeric columns use non-negative `NUMERIC(20,0)` constraints. Runtime inputs are bounded to JavaScript safe integers. User-controlled values are passed as SQL parameters; update column names come from a fixed allowlist.

Pool and swap write endpoints trust an authenticated caller. They do not prove that the provided values correspond to Soroban contract state. The repository has no contract event ABI or RPC event source, so chain ingestion, idempotency, ledger cursor recovery, and reorg correction are not implemented.

## API compatibility

New routes use `/api/v1`. The previous `/api/...` paths remain registered as aliases. `openapi/openapi.json` is generated from Fastify route schemas and checked for drift in CI.

## Operational limitations

- Database setup is not a versioned migration system.
- Volume counters are not calculated from timestamped swap events.
- WebSocket messages are process-local, not durable, and not synchronized across replicas.
- Horizon retries have bounded exponential delays but no explicit application-level deadline.
- The generated API spec does not describe Soroban contract calls; no ABI is available.
