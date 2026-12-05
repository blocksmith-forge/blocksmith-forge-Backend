# Security Policy

## Supported scope

This repository's supported scope is the Node.js API, PostgreSQL integration, configuration, and Stellar Horizon proxy.

## Threat model

Potential adversaries include unauthenticated HTTP callers, malicious web origins, malformed clients, database credential attackers, and Horizon outage/integrity conditions.

Controls include:

- Bearer mutation authentication in configured deployments
- Production startup enforcement for a strong mutation key
- CORS origin allowlisting
- Fastify rate limiting
- Strict pool/account identifier validation
- Safe-integer and non-negative amount validation
- Fixed SQL update column allowlist
- PostgreSQL constraints and transactional swap writes
- Least-privilege database role guidance

## Known limitations

- `API_MUTATION_KEY` is a shared secret, not identity or role management.
- Horizon account data depends on upstream availability and integrity.
- Swap recording is not cryptographically tied to a Stellar transaction.
- In-process WebSocket state is not durable or multi-instance coordinated.
- PostgreSQL TLS verification is enabled only when `DB_SSL=true`.

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Email the maintainers at the security contact listed in the repository organization profile and include:

- affected component and version
- reproducible steps
- impact assessment
- proposed mitigation, if available

We will acknowledge reports promptly, work on a coordinated fix, and publish a disclosure only after a fix or mitigation is available.

## Operational recommendations

- Use a secrets manager for `API_MUTATION_KEY`, database credentials, and Horizon configuration.
- Run PostgreSQL with a dedicated least-privilege role.
- Deploy behind TLS.
- Restrict CORS to production frontend origins.
- Restrict mutation access to trusted indexer/operator networks.
- Monitor 401/403/429/500 rates and database connection saturation.
