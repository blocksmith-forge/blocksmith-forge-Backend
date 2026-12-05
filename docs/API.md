# API Reference

Base URL: `http://localhost:3000` by default.

## Read endpoints

### `GET /health`

Returns process health.

### `GET /ready`

Checks PostgreSQL connectivity and returns readiness.

### `GET /api/pools`

Returns all pools and a count.

### `GET /api/pools/:poolId`

Returns one pool.

### `GET /api/pools/:poolId/volume`

Returns 24-hour, 7-day, and total volume metrics.

### `GET /api/pools/:poolId/reserves`

Returns reserve values and the pool update timestamp.

### `GET /api/volume/24h`

Returns aggregate 24-hour volume.

### `GET /api/accounts/:accountId`

Returns normalized public account data from Horizon. The account ID must be a valid public Stellar account ID.

## Mutation endpoints

Mutation endpoints require `Authorization: Bearer <API_MUTATION_KEY>` whenever the key is configured. Production startup requires the key.

### `POST /api/pools/:poolId/update`

Updates allowlisted fields:

- `tokenA`
- `tokenB`
- `reserveA`
- `reserveB`
- `totalLiquidity`
- `lpTokenSupply`

Reserve and liquidity values must be non-negative safe integers.

### `POST /api/swaps/record`

Body:

```json
{
  "poolId": "pool-1",
  "amountIn": 100,
  "amountOut": 95
}
```

`amountOut`, if supplied, must be a non-negative safe integer. The current implementation uses `amountIn` as the persisted volume amount.

## WebSocket

Connect to `/ws`. The server sends a connection event and broadcasts `pool_update` and `swap_recorded` events as JSON.

```json
{
  "type": "swap_recorded",
  "data": {
    "poolId": "pool-1",
    "amountIn": 100
  }
}
```
