---
title: "Generate a typed client after the Soroban ABI is published"
labels: ["help wanted", "docs"]
---

## Context

There is no stable contract ABI or deployment manifest to generate a safe
shared client from (`AUDIT.md`, contract client finding).

## Proposed work

- Coordinate an ABI/versioning contract with the contracts repository.
- Generate and pin a client from a verified published artifact.
- Add compatibility checks and typed API integration tests.

## Acceptance criteria

- Client generation is reproducible and tied to a contract version/hash.
- No hand-authored placeholder ABI or unverified address is shipped.
- Keep this issue blocked until the ABI is available.
