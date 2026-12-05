# Architecture

## Runtime

The service is a Node.js TypeScript application built with Fastify. `src/start.ts` validates environment configuration, initializes PostgreSQL, and starts the listener. `src/index.ts` builds an import-safe Fastify instance for testing and embedding.

## Components

| Component       | Responsibility                                   |
| --------------- | ------------------------------------------------ |
| `src/start.ts`  | Environment validation and process lifecycle     |
| `src/index.ts`  | HTTP, WebSocket, CORS, rate limiting, validation |
| `src/db.ts`     | PostgreSQL schema and metrics operations         |
| Stellar Horizon | Public account lookup                            |

## Data flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Fastify API
    participant P as PostgreSQL
    participant H as Horizon

    C->>A: GET /api/pools
    A->>P: SELECT pool rows
    P-->>A: Pool rows
    A-->>C: JSON response

    C->>A: POST /api/swaps/record
    A->>A: Authenticate + validate
    A->>P: Transactional volume update
    P-->>A: Commit
    A-->>C: success
    A-->>C: WebSocket broadcast

    C->>A: GET /api/accounts/:id
    A->>H: account lookup
    H-->>A: account record
    A-->>C: normalized JSON
```

## Storage

PostgreSQL stores pools and volume metrics. Numeric metric fields use `NUMERIC(20,0)` with non-negative checks. API values must be JavaScript safe integers. Pool update keys are allowlisted and mapped to fixed SQL columns.

## Security boundaries

- Read endpoints are public.
- Mutation endpoints require `Authorization: Bearer <API_MUTATION_KEY>` when configured.
- Production startup refuses to run without a sufficiently long mutation key.
- CORS origins default to localhost and can be configured.
- Request bodies are bounded semantically and field allowlists prevent SQL identifier injection.

## Known limitations

- Schema setup is implemented as startup SQL, not a versioned migration system.
- Swap recording is an external indexing write; it does not verify a Stellar transaction.
- Volume counters require at least one later swap to evaluate time-window boundaries.
- WebSocket broadcasts are process-local and do not scale across multiple replicas.
- No distributed cache or queue is included.
