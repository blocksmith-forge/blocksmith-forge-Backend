---
title: "Bound Horizon request duration and expose upstream failure state"
labels: ["help wanted"]
---

## Context

`AUDIT.md` notes that Horizon retries are bounded, but requests have no explicit
application deadline or operational observability.

## Proposed work

- Add a configurable finite timeout for Horizon account requests.
- Return a stable upstream error response when the deadline expires.
- Add tests for timeout, retry exhaustion, and upstream 404 behavior.

## Acceptance criteria

- No Horizon request can hold an HTTP request open indefinitely.
- Timeout settings are validated and documented without exposing secrets.
