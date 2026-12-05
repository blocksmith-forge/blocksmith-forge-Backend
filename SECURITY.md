# Security Policy

## Threat model

| Asset                          | Threat                                         | Mitigation                                                                                   | Test coverage                                                                                            |
| ------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Pool and volume records        | Forged or malformed writes                     | Bearer key, strict schemas, safe integer checks, SQL parameter binding, fixed update columns | `test/server.test.ts`: mutation authorization and validation; `test/db.test.ts`: allowlisted update path |
| API availability               | Request floods                                 | Global Fastify rate limiting and 1 MiB request body limit                                    | `test/server.test.ts`: limit returns 429                                                                 |
| Browser-accessible API         | Untrusted cross-origin reads                   | Exact CORS origin allowlist; disallowed origins receive no allow-origin header               | `test/server.test.ts`: disallowed-origin response                                                        |
| Internal service configuration | Secret exposure in logs or source              | Environment-only secrets, redacted authorization/cookie headers, safe error responses        | No automated secret/log assertion yet (**TODO**)                                                         |
| PostgreSQL data                | SQL injection or accidental negative metrics   | Parameterized values, fixed column mapping, database non-negative checks                     | `test/db.test.ts`; real PostgreSQL integration in `test/db.integration.test.ts`                          |
| Horizon account query          | Invalid IDs and transient upstream failure     | Stellar StrKey checksum validation and bounded retry/backoff for transient failures          | `test/server.test.ts`: invalid ID, retry, and not-found cases                                            |
| Chain-derived metrics          | Fake, duplicated, stale, or reorganized events | **Not implemented**; a trusted contract event indexer and durable ledger cursor are required | **TODO: blocked on contract ABI and RPC requirements**                                                   |

## Known limitations

- Mutation API authentication is a shared bearer key, not operator identity, roles, or per-action authorization.
- Swap amounts and pool metrics are caller supplied and are not tied to finalized Soroban events.
- No event idempotency, durable ledger checkpoint, missed-ledger replay, or reorg correction exists.
- WebSocket updates are in-memory and are not replayable across reconnects or process replicas.
- Horizon retry is bounded but has no explicit request deadline or circuit breaker.
- Database startup creates missing tables but does not migrate an existing schema.
- Automated log redaction of authorization and cookie headers is configured; a focused secret-leak test is still needed.

## Reporting a vulnerability

Please report suspected vulnerabilities privately to **TODO: provide a monitored security contact email or disclosure URL**. Do not include production credentials, private keys, or personal data in a report. Include the affected component, reproducible steps, impact, and a suggested mitigation where possible.

We will acknowledge reports and coordinate disclosure after a fix or mitigation is available. This repository's [AUDIT.md](AUDIT.md) is an internal review, not an independent security audit.

## Operational guidance

- Set `API_MUTATION_KEY` from a secret manager; never commit it.
- Use a dedicated least-privilege PostgreSQL role and TLS where required.
- Set exact production `CORS_ORIGIN` values and serve the API behind TLS.
- Restrict mutation routes to trusted operator/indexer networks.
- Rotate the shared mutation key when staff or service ownership changes.
- Configure upstream gateway rate limiting if clients share a proxy IP; Fastify does not trust forwarded headers by default.
