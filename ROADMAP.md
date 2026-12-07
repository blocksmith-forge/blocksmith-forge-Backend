# Roadmap

Milestones reflect the current grant scope and the open work documented in
[AUDIT.md](./AUDIT.md). Dates and external outcomes remain TODO until confirmed.

## M1 — Verifiable API and local demo

- [x] Strictly validate requests, expose `/api/v1` with compatibility aliases,
      commit the OpenAPI contract, and add health/readiness endpoints.
- [x] Provide a Docker Compose demo, repeat-safe seed data, and an endpoint
      smoke test.
- [ ] Run the demo on a clean machine and record the actual output and images.

## M2 — Trustworthy on-chain data

- [ ] Obtain the Soroban contract ABI, RPC endpoint, and event-finality
      requirements.
- [ ] Implement a durable event cursor, idempotent ingestion, replay, and
      reorg/missed-ledger recovery.
- [ ] Replace or clearly deprecate caller-submitted metric writes once verified
      chain ingestion is available.

## M3 — Operational readiness

- [ ] Add versioned PostgreSQL migrations and a tested rollback procedure.
- [ ] Run and publish reproducible load measurements for the target deployment.
- [ ] Add explicit upstream deadlines and operational observability for Horizon.

## M4 — Shared contract integration

- [ ] Generate a typed contract client when the contract ABI and deployment
      configuration are stable.
- [ ] Record verified Testnet service and contract addresses after deployment.
