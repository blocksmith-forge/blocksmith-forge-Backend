# Contributing

## Setup

```bash
cp .env.example .env
npm ci
npm run build
npm test
```

## Development rules

- Keep changes focused and backward compatible.
- Add or update tests for behavior changes.
- Add TSDoc for public types and functions.
- Validate external input at API boundaries.
- Never log secrets or credentials.
- Use parameterized SQL; never interpolate request keys or values.

## Validation

Before opening a pull request:

```bash
npm run build
npm run format:check
npm run lint
npm test
npm run test:coverage
npm run audit
```

## Commit style

Use conventional commits, for example:

- `fix(db): prevent negative swap amounts`
- `test(api): cover pool update authorization`
- `docs(readme): add quick start`

## Branch protection recommendations

For the default branch, require the CI workflow to pass before merge and require at least one approving review. Dismiss stale approvals when new commits are pushed, require conversation resolution, and disallow force pushes and branch deletion.
