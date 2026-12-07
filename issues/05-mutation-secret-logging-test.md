---
title: "Test that mutation credentials never appear in logs"
labels: ["good first issue", "security"]
---

## Context

`SECURITY.md` marks automated secret/log-redaction assertions as TODO.

## Proposed work

- Capture structured logs for an authorized and rejected mutation request.
- Assert the bearer value and sensitive request fields do not appear in output.
- Keep test credentials synthetic and ensure failures do not print them.

## Acceptance criteria

- Tests fail if the literal mutation key is present in captured logs.
- Existing request-ID and error-response behavior remains unchanged.
