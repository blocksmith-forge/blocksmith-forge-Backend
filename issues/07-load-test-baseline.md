---
title: "Measure and document an API load-test baseline"
labels: ["help wanted", "docs"]
---

## Context

`AUDIT.md` and `docs/LOAD_TESTING.md` identify the absence of real load
measurements. Do not invent throughput or latency numbers.

## Proposed work

- Run the existing k6 scenario against a documented, disposable environment.
- Record environment, dataset, command, actual output, and limitations.
- Do not promote local results to a production capacity claim.

## Acceptance criteria

- The committed report contains reproducible measurements from a real run.
- If no runnable test environment is available, document the blocker rather
  than filling the report with estimates.
