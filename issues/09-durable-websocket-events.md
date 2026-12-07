---
title: "Define durable update delivery for multiple API replicas"
labels: ["help wanted"]
---

## Context

Current WebSocket broadcasts are process-local and are neither replayable nor
synchronized across replicas (`AUDIT.md`, WebSocket finding).

## Proposed work

- Define delivery, ordering, retention, and replay requirements.
- Compare a PostgreSQL-backed event log with a dedicated broker.
- Add reconnect/replay integration tests after the design is approved.

## Acceptance criteria

- The design documents duplicate and missed-message semantics.
- The selected design can recover after a process restart and scale to replicas.
