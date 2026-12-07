---
title: "Introduce versioned PostgreSQL migrations"
labels: ["good first issue", "help wanted"]
---

## Context

`AUDIT.md` records that runtime `CREATE TABLE IF NOT EXISTS` does not evolve
existing schemas safely.

## Proposed work

- Select and document a migration approach compatible with the current
  PostgreSQL service.
- Move schema changes into ordered, repeatable migration files.
- Add tests that migrate an empty database and upgrade a prior schema.

## Acceptance criteria

- Startup does not silently claim an existing schema is current.
- Migration failure is visible and does not leave a partially applied version.
- A documented rollback/forward-recovery procedure exists.
