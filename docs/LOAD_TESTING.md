# Load-test notes

No measured load-test results are available yet. Do not treat example parameters below as capacity or latency claims.

## Scenario

The k6 script under [`load-tests/api.js`](../load-tests/api.js) exercises the liveness endpoint and paginated pool-list endpoint. It uses a small fixed virtual-user profile so the run is easy to reproduce; adjust the profile only when recording the exact test configuration with results.

## Run

Start the local stack with `docker compose up --build`, then run:

```bash
k6 run -e BASE_URL=http://localhost:3000 load-tests/api.js
```

Record the following alongside the complete k6 output:

- **Status:** TODO
- **Date/time and commit:** TODO
- **Host/container resource limits:** TODO
- **PostgreSQL version and dataset size:** TODO
- **k6 version and scenario settings:** TODO
- **Requests/second and p50/p95/p99 latency:** TODO
- **Error rate:** TODO
- **Database and application resource observations:** TODO

Do not publish results collected against a materially different setup as production capacity claims.
