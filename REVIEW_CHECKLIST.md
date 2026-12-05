# Review Checklist

## Completed

- [x] Audited repository structure and source
- [x] Documented findings in `AUDIT.md`
- [x] Repaired TypeScript build
- [x] Added strict request validation
- [x] Added mutation authentication
- [x] Added CORS allowlisting and rate limiting
- [x] Removed arbitrary SQL identifier interpolation
- [x] Added PostgreSQL constraints and transactions
- [x] Added 24-hour and 7-day volume window resets
- [x] Upgraded vulnerable Stellar SDK dependency
- [x] Added health/readiness endpoints
- [x] Added unit and integration-style API tests
- [x] Added Vitest/V8 coverage reporting
- [x] Added GitHub Actions CI
- [x] Added exact dependency versions and lockfile
- [x] Added MIT license
- [x] Added testnet interaction script
- [x] Added Makefile and environment template
- [x] Added architecture, security, API, contributor, and conduct documentation
- [x] Added issue and pull request templates

## Verification

- `npm run build`: pass
- `npm run format:check`: pass
- `npm run lint`: pass
- `npm test`: pass, 19 tests
- `npm run test:coverage`: pass, 91.5% line and 75.96% branch coverage
- `npm run audit`: pass with zero vulnerabilities after `npm audit fix`

## Manual input still required

- [ ] Deployed backend/testnet URL
- [ ] Deployed smart-contract addresses, if contracts exist elsewhere
- [ ] Demo URL
- [ ] Team or maintainer contact for responsible disclosure
- [ ] Production database credentials
- [ ] Production `API_MUTATION_KEY`
- [ ] Production CORS origins
- [ ] Horizon testnet/mainnet selection
- [ ] Migration strategy for existing PostgreSQL deployments
- [ ] Decision whether swap `amountOut` should be persisted separately
- [ ] Decision whether mutation API should use full identity/role management instead of a shared key

## Reviewer notes

This repository contains no smart-contract source. No deployed contract address or audit claim should be inferred. A separate on-chain repository is required for contract-level review.
