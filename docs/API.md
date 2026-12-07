# API Reference

The versioned API base path is `/api/v1`. Existing `/api` endpoints remain as compatibility aliases. The generated [OpenAPI 3 document](https://github.com/blocksmith-forge/blocksmith-forge-Backend/blob/main/openapi/openapi.json) is also served by the running API at `/openapi.json`.

## Health

| Method | Path            | Description             |
| ------ | --------------- | ----------------------- |
| `GET`  | `/health`       | Process liveness        |
| `GET`  | `/ready`        | PostgreSQL connectivity |
| `GET`  | `/openapi.json` | OpenAPI 3 specification |

## Pool and volume endpoints

### `GET /api/v1/pools`

Query parameters:

- `limit`: integer from 1 to 100; default 50
- `offset`: integer from 0 to 1,000,000,000; default 0

Returns `{ pools, count, totalCount, limit, offset }`. `totalCount` is represented as a decimal string to preserve exactness.

### `GET /api/v1/pools/:poolId`

Returns a pool row. Pool identifiers must match `[A-Za-z0-9_-]{1,255}`.

### `GET /api/v1/pools/:poolId/reserves`

Returns reserve A/B and the last database update time.

### `GET /api/v1/pools/:poolId/volume`

Returns the pool's current volume counters.

### `GET /api/v1/volume/24h`

Returns the sum of stored `volume_24h` counters. These counters are not derived from timestamped event history and must not be interpreted as exact rolling-window measurements.

## Stellar account endpoint

### `GET /api/v1/accounts/:accountId`

Validates the Stellar StrKey public account and returns the account ID, sequence, and balances from the configured Horizon endpoint. Transient errors receive bounded exponential retry; 404 responses are not retried.

## Mutation endpoints

Both require `Authorization: Bearer <API_MUTATION_KEY>` when a key is configured. Production configuration requires this key. Inputs must use safe integers; swap amounts must be positive.

### `POST /api/v1/pools/:poolId/update`

Accepts one or more allowlisted fields: `tokenA`, `tokenB`, `reserveA`, `reserveB`, `totalLiquidity`, `lpTokenSupply`.

### `POST /api/v1/swaps/record`

Request:

```json
{
  "poolId": "pool-1",
  "amountIn": 100,
  "amountOut": 95
}
```

The current data model records `amountIn` as volume. `amountOut` is accepted for compatibility but is not stored separately. This route does not verify a chain transaction.

## Error format

Errors use a stable envelope with a request ID:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "requestId": "req-1"
  }
}
```

## WebSocket

Connect to `/ws`. Current connections receive a `connected` event; pool and swap mutations broadcast process-local events. The server does not persist or replay events.
