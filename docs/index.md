---
title: Blocksmith Forge Backend
---

# Blocksmith Forge Backend

TypeScript/Fastify API for PostgreSQL-backed pool metrics and public Stellar
account lookups.

- [API reference](API.md), including health, pool, volume, account, mutation,
  and WebSocket routes.
- [OpenAPI 3 specification](https://github.com/blocksmith-forge/blocksmith-forge-Backend/blob/main/openapi/openapi.json).
- [Architecture and data flow](https://github.com/blocksmith-forge/blocksmith-forge-Backend/blob/main/ARCHITECTURE.md).
- [Roadmap](https://github.com/blocksmith-forge/blocksmith-forge-Backend/blob/main/ROADMAP.md) and [known limitations](https://github.com/blocksmith-forge/blocksmith-forge-Backend#known-limitations).

Pool and swap metric mutations are caller-submitted. The API does not verify
them against Soroban events; see the API reference and internal
[readiness review](https://github.com/blocksmith-forge/blocksmith-forge-Backend/blob/main/AUDIT.md).
