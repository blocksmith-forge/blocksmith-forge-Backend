# Blocksmith Forge Backend

[![CI](https://github.com/blocksmith-forge/blocksmith-forge-Backend/actions/workflows/ci.yml/badge.svg)](https://github.com/blocksmith-forge/blocksmith-forge-Backend/actions/workflows/ci.yml)
![Coverage](https://img.shields.io/badge/coverage-91.5%25-brightgreen)
![Node.js](https://img.shields.io/badge/node-%3E%3D22.12-brightgreen)

An authenticated PostgreSQL-backed metrics API and Stellar Horizon gateway for Blocksmith Forge DeFi pool data.

## Problem and solution

DeFi frontends need reliable pool reserves, trading volume, account data, and real-time updates without coupling presentation code directly to a chain node. This service validates and exposes that data over REST and WebSocket, stores indexable metrics in PostgreSQL, and reads public account state from Stellar Horizon.

## Features

- Pool reserve and volume metrics
- 24-hour and 7-day rolling volume counters
- Stellar Horizon account lookup
- WebSocket pool/swap update events
- API mutation authentication
- Allowlisted pool update fields
- Safe-integer request validation
- Health and readiness probes
- CORS allowlist and rate limiting

## Architecture

```mermaid
flowchart LR
    Frontend[Frontend or operator] -->|REST / WebSocket| API[Fastify API]
    API -->|validated SQL| DB[(PostgreSQL)]
    API -->|Horizon calls| Horizon[Stellar Horizon]
    Horizon --> Stellar[Stellar network]
```

See [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/API.md](docs/API.md).

## Quick start

Requires Node.js 22.12+ and PostgreSQL.

```bash
git clone https://github.com/blocksmith-forge/blocksmith-forge-Backend.git
cd blocksmith-forge-Backend
cp .env.example .env
npm ci
npm run build
npm start
```

Configure `DB_*`, `CORS_ORIGIN`, and `API_MUTATION_KEY` before production startup. Production startup requires `API_MUTATION_KEY` to be at least 32 characters.

## Usage

```bash
# Health
curl http://localhost:3000/health

# Pools
curl http://localhost:3000/api/pools

# 24h aggregate volume
curl http://localhost:3000/api/volume/24h

# Authenticated pool update
curl -X POST http://localhost:3000/api/pools/pool-1/update \
  -H "Authorization: Bearer ${API_MUTATION_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"reserveA":1000,"reserveB":2000}'

# Authenticated swap recording
curl -X POST http://localhost:3000/api/swaps/record \
  -H "Authorization: Bearer ${API_MUTATION_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"poolId":"pool-1","amountIn":100,"amountOut":95}'
```

## Testnet and deployed addresses

The service supports a configurable Stellar testnet Horizon URL and does not currently own or deploy smart contracts.

- Horizon testnet URL: configurable through `HORIZON_URL`; default is `https://horizon-testnet.stellar.org`
- Deployed backend address: **TODO**
- Deployed contract addresses: **TODO**
- Demo URL: **TODO**

## Development

```bash
npm run dev
npm test
npm run test:coverage
npm run lint
npm run format
make deploy
```

The coverage report is generated with Vitest/V8. The latest local run measured **91.5% line coverage** and **75.96% branch coverage**. Coverage thresholds are configured in `vitest.config.ts`.

## Roadmap

- Add PostgreSQL migrations instead of startup-only schema creation
- Add signed/indexed chain event ingestion
- Add pagination and cursor-based pool queries
- Add persistent API metrics and tracing
- Add deployment manifests and production secrets guidance
- Document deployed backend/contracts when addresses are supplied

## Security

Do not expose mutation endpoints without a strong `API_MUTATION_KEY`. Database credentials and Horizon URLs must be supplied explicitly in production. See [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
