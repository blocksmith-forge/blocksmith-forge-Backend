---
title: "Add durable Soroban cursor and missed-ledger recovery"
labels: ["help wanted", "security"]
---

## Context

`AUDIT.md` notes that the backend cannot resume a Soroban event stream or
reconcile missed ledgers and reorganizations.

## Proposed work

- Add versioned persistence for a confirmed ledger cursor.
- Make replay idempotent and document how finality/reorg corrections are
  applied.
- Add integration tests for restart, duplicate delivery, gaps, and rollback.

## Acceptance criteria

- A restart resumes from the durable cursor without double-counting events.
- Recovery behavior is tested against PostgreSQL and documented.
- Do not implement until the contract ABI and finality policy are agreed.
