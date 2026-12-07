# Blocksmith Forge Backend

[![CI](https://github.com/blocksmith-forge/blocksmith-forge-Backend/actions/workflows/ci.yml/badge.svg)](https://github.com/blocksmith-forge/blocksmith-forge-Backend/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/blocksmith-forge/blocksmith-forge-Backend?include_prereleases)](https://github.com/blocksmith-forge/blocksmith-forge-Backend/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

TypeScript API service for Blocksmith Forge pool metrics and public Stellar account data.

## What this service does

The service exposes PostgreSQL-backed pool and volume metrics, provides a read-only Stellar Horizon account endpoint, and broadcasts process-local update notifications over WebSocket. Pool and swap metric writes are accepted through authenticated API endpoints.

**This checkout does not contain a Soroban event indexer or contract sources.** Caller-supplied metric writes are not verified against chain events.

## Architecture

```mermaid
flowchart LR
    Client[Frontend / operator] -->|REST, WebSocket| API[Fastify API]
    API -->|bounded parameterized queries| DB[(PostgreSQL)]
    API -->|validated account lookup + retry| Horizon[Stellar Horizon]
    Horizon --> Stellar[Stellar network]
```

## Quick start

Requires Docker Compose v2 and `make`. The checked-in `.env.example` uses
development-only local credentials; never use them outside a local demo.

```bash
git clone https://github.com/blocksmith-forge/blocksmith-forge-Backend.git
cd blocksmith-forge-Backend
cp .env.example .env
make demo
```

The demo builds and starts PostgreSQL/API, seeds a repeat-safe example pool, and
smoke-tests every HTTP route and the WebSocket welcome event. The API listens on
`http://localhost:3000`. Run `make demo-down` to stop it without deleting data.

## API endpoints

All new clients should use `/api/v1`. The previous `/api` route paths remain as compatibility aliases.

| Method | Path                              | Purpose                            | Auth       |
| ------ | --------------------------------- | ---------------------------------- | ---------- |
| `GET`  | `/health`                         | Liveness probe                     | No         |
| `GET`  | `/ready`                          | PostgreSQL readiness probe         | No         |
| `GET`  | `/openapi.json`                   | Generated OpenAPI 3 document       | No         |
| `GET`  | `/api/v1/pools?limit=50&offset=0` | Bounded pool listing               | No         |
| `GET`  | `/api/v1/pools/:poolId`           | Pool details                       | No         |
| `GET`  | `/api/v1/pools/:poolId/reserves`  | Pool reserves                      | No         |
| `GET`  | `/api/v1/pools/:poolId/volume`    | Pool volume metrics                | No         |
| `GET`  | `/api/v1/volume/24h`              | Aggregate 24-hour volume counter   | No         |
| `GET`  | `/api/v1/accounts/:accountId`     | Stellar Horizon account query      | No         |
| `POST` | `/api/v1/pools/:poolId/update`    | Update pool metrics                | Bearer key |
| `POST` | `/api/v1/swaps/record`            | Record caller-supplied swap volume | Bearer key |
| `GET`  | `/ws` (WebSocket)                 | Process-local update events        | No         |

Pool listing supports `limit` from 1 to 100 and `offset` from 0 to 1,000,000,000. Errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "requestId": "req-1"
  }
}
```

Pool updates and swap recording use `Authorization: Bearer <API_MUTATION_KEY>`. In production, `API_MUTATION_KEY` must be explicitly configured and at least 32 characters. See the [API reference](docs/API.md) and generated [OpenAPI document](openapi/openapi.json).

## Development

```bash
npm ci
npm run typecheck
npm run build
npm test
npm run test:integration
npm run lint
npm run audit
npm run openapi:generate
```

The PostgreSQL integration test requires `DB_INTEGRATION_TEST=true` and a disposable test database configured with `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`. CI starts an isolated PostgreSQL service for it.

## Deployed service

- Deployed backend URL: **TODO**
- Deployed contract IDs: **TODO**
- Demo URL: **TODO**

## Known limitations

- Pool and swap updates are caller-submitted; the service does not verify Soroban transactions or contract events.
- There is no ledger cursor, event deduplication key, missed-ledger recovery, or reorg reconciliation.
- The contract repository and ABI are not included, so a shared typed contract client cannot be generated here.
- Volume fields are maintained as counters and are not computed from timestamped swap-event history; they must not be interpreted as exact rolling windows.
- Database schema creation uses `CREATE TABLE IF NOT EXISTS`, not versioned migrations for existing installations.
- WebSocket broadcasts are process-local and cannot replay missed updates or synchronize replicas.
- Horizon requests retry transient failures but have no explicit application-level deadline.
- No load-test measurements have been collected; see [load-test notes](docs/LOAD_TESTING.md).

## Roadmap

| Milestone              | Deliverable                                                                 | Status                                               |
| ---------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------- |
| Input/API hardening    | Validated inputs, paginated pools, standard errors, OpenAPI                 | Implemented; local checks pass, remote CI pending    |
| Chain ingestion        | Contract event decoder, durable cursor, idempotency, missed-ledger recovery | Blocked on contract ABI and Soroban RPC requirements |
| Database operations    | Versioned migrations and deployment rollback procedure                      | Planned                                              |
| Operational confidence | Production-like load test and recorded environment/results                  | Planned; no measurements yet                         |
| Contract client        | Generated typed client shared with the contracts repository                 | Blocked on repository/ABI access                     |

## Related repositories

- [Soroban AMM contracts](https://github.com/blocksmith-forge/blocksmith-forge-contracts)
- [Frontend](https://github.com/blocksmith-forge/blocksmith-forge-Frontend)

## License and contributing

MIT licensed; see [LICENSE](LICENSE). Contributions are described in [CONTRIBUTING.md](CONTRIBUTING.md), and security reporting guidance is in [SECURITY.md](SECURITY.md).
The [API reference](docs/API.md) and [OpenAPI specification](openapi/openapi.json)
are also available through the documentation site after GitHub Pages is enabled
(expected URL: `https://blocksmith-forge.github.io/blocksmith-forge-Backend/`).
For support and funding status, see [SUPPORT.md](SUPPORT.md).
