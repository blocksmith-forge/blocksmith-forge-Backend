---
title: "Design a verified Soroban event indexer"
labels: ["help wanted", "security"]
---

## Context

`AUDIT.md` identifies caller-submitted pool and swap metrics as an integrity
limitation. This repository does not yet have the contract ABI, deployment
addresses, RPC endpoint, or finality/reorg requirements needed to verify events.

## Proposed work

- Document required contract event schemas and RPC capabilities with the
  contracts maintainers.
- Propose a read-only event decoder and trust boundary before implementing it.
- Keep the work blocked until required ABI and deployment inputs are confirmed.

## Acceptance criteria

- The design specifies event provenance, finality, idempotency, and failure
  behavior.
- No placeholder contract addresses or unverified metric source is presented as
  production-ready.
