---
title: "Test API startup against existing PostgreSQL schemas"
labels: ["help wanted", "tests"]
---

## Context

The current PostgreSQL integration test covers a disposable database, but
existing schema upgrades and rollback behavior remain unverified
(`AUDIT.md`, database operations findings).

## Proposed work

- Add fixtures for supported previous schema versions.
- Verify startup/migrations preserve pool and volume records.
- Document unsupported schema states and recovery instructions.

## Acceptance criteria

- Compatibility tests run in CI against PostgreSQL.
- Upgrade failures are explicit and preserve recoverable data.
