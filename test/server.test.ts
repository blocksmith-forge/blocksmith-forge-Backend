import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  pools: new Map<string, Record<string, unknown>>(),
  volumes: new Map<string, Record<string, unknown>>(),
  accountError: null as unknown,
  accountCalls: 0,
  accountFailures: 0,
}));

vi.mock("../src/db", () => ({
  PoolNotFoundError: class PoolNotFoundError extends Error {},
  closePool: vi.fn(async () => undefined),
  pingDatabase: vi.fn(async () => undefined),
  getAllPools: vi.fn(async (limit = 50, offset = 0) => {
    const pools = Array.from(state.pools.values());
    return {
      pools: pools.slice(offset, offset + limit),
      totalCount: String(pools.length),
    };
  }),
  getPool: vi.fn(async (poolId: string) => state.pools.get(poolId) ?? null),
  getTotalVolume24h: vi.fn(async () =>
    Array.from(state.volumes.values()).reduce(
      (sum, volume) => sum + Number(volume.volume_24h),
      0,
    ),
  ),
  getVolumeMetrics: vi.fn(
    async (poolId: string) => state.volumes.get(poolId) ?? null,
  ),
  recordSwap: vi.fn(async (poolId: string, amount: number) => {
    if (!state.pools.has(poolId)) throw new Error("Pool not found");
    const current = state.volumes.get(poolId);
    state.volumes.set(poolId, {
      pool_id: poolId,
      volume_24h: String((Number(current?.volume_24h) || 0) + amount),
      volume_7d: String((Number(current?.volume_7d) || 0) + amount),
      total_volume: String((Number(current?.total_volume) || 0) + amount),
    });
  }),
  updatePool: vi.fn(
    async (poolId: string, updates: Record<string, unknown>) => {
      const pool = state.pools.get(poolId);
      if (!pool) throw new Error("Pool not found");
      const mapping: Record<string, string> = {
        reserveA: "reserve_a",
        reserveB: "reserve_b",
        tokenA: "token_a",
        tokenB: "token_b",
        totalLiquidity: "total_liquidity",
        lpTokenSupply: "lp_token_supply",
      };
      const updated = { ...pool };
      for (const [key, value] of Object.entries(updates)) {
        updated[mapping[key] ?? key] = value;
      }
      state.pools.set(poolId, updated);
      return updated;
    },
  ),
}));

vi.mock("@stellar/stellar-sdk", () => ({
  Horizon: {
    Server: class {
      accounts() {
        return {
          accountId: (accountId: string) => ({
            call: async () => {
              state.accountCalls += 1;
              if (state.accountFailures > 0) {
                state.accountFailures -= 1;
                throw new Error("Transient Horizon failure");
              }
              if (state.accountError) throw state.accountError;
              if (
                accountId ===
                "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
              ) {
                return {
                  account_id: accountId,
                  sequence: "123",
                  balances: [],
                };
              }
              throw { response: { status: 404 } };
            },
          }),
        };
      }
    },
  },
  StrKey: {
    isValidEd25519PublicKey: (value: string) => /^G[A-Z2-7]{55}$/.test(value),
  },
}));

import { buildServer } from "../src/index";

beforeEach(() => {
  state.pools.clear();
  state.volumes.clear();
  state.accountError = null;
  state.accountCalls = 0;
  state.accountFailures = 0;
});

describe("Blocksmith Forge API", () => {
  it("reports health and readiness", async () => {
    const app = await buildServer({
      mutationKey: "test-mutation-key-that-is-at-least-32-characters",
    });
    const health = await app.inject({ method: "GET", url: "/health" });
    const ready = await app.inject({ method: "GET", url: "/ready" });
    expect(health.statusCode).toBe(200);
    expect(health.headers["x-content-type-options"]).toBe("nosniff");
    expect(ready.statusCode).toBe(200);
    await app.close();
  });

  it("lists and retrieves pools", async () => {
    state.pools.set("pool-1", {
      pool_id: "pool-1",
      reserve_a: "100",
      reserve_b: "200",
    });
    const app = await buildServer();
    expect(
      (await app.inject({ method: "GET", url: "/api/pools" })).json().count,
    ).toBe(1);
    const versioned = await app.inject({
      method: "GET",
      url: "/api/v1/pools?limit=1&offset=0",
    });
    expect(versioned.statusCode).toBe(200);
    expect(versioned.json().totalCount).toBe("1");
    expect(
      (await app.inject({ method: "GET", url: "/api/pools/pool-1" }))
        .statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: "GET", url: "/api/pools/missing" }))
        .statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ method: "GET", url: "/api/pools/bad id" }))
        .statusCode,
    ).toBe(400);
    await app.close();
  });

  it("rejects unauthorized pool updates and swap records", async () => {
    const app = await buildServer({
      mutationKey: "test-mutation-key-that-is-at-least-32-characters",
    });
    state.pools.set("pool-1", { pool_id: "pool-1" });
    const update = await app.inject({
      method: "POST",
      url: "/api/pools/pool-1/update",
      payload: { reserveA: 10 },
    });
    const swap = await app.inject({
      method: "POST",
      url: "/api/swaps/record",
      payload: { poolId: "pool-1", amountIn: 10 },
    });
    expect(update.statusCode).toBe(401);
    expect(swap.statusCode).toBe(401);
    await app.close();
  });

  it("supports the full pool update and swap flow", async () => {
    const app = await buildServer({
      mutationKey: "test-mutation-key-that-is-at-least-32-characters",
    });
    state.pools.set("pool-1", {
      pool_id: "pool-1",
      reserve_a: "100",
      reserve_b: "200",
    });
    const headers = {
      authorization: "Bearer test-mutation-key-that-is-at-least-32-characters",
    };
    const update = await app.inject({
      method: "POST",
      url: "/api/pools/pool-1/update",
      headers,
      payload: { reserveA: 150 },
    });
    const swap = await app.inject({
      method: "POST",
      url: "/api/swaps/record",
      headers,
      payload: { poolId: "pool-1", amountIn: 25, amountOut: 24 },
    });
    const reserves = await app.inject({
      method: "GET",
      url: "/api/pools/pool-1/reserves",
    });
    const volume = await app.inject({
      method: "GET",
      url: "/api/pools/pool-1/volume",
    });
    expect(update.statusCode).toBe(200);
    expect(update.json().reserve_a).toBe("150");
    expect(swap.statusCode).toBe(200);
    expect(reserves.statusCode).toBe(200);
    expect(volume.statusCode).toBe(200);
    expect(volume.json().total_volume).toBe("25");
    await app.close();
  });

  it("rejects unknown update fields and unsafe swap amounts", async () => {
    const app = await buildServer({
      mutationKey: "test-mutation-key-that-is-at-least-32-characters",
    });
    state.pools.set("pool-1", { pool_id: "pool-1" });
    const headers = {
      authorization: "Bearer test-mutation-key-that-is-at-least-32-characters",
    };
    const unknown = await app.inject({
      method: "POST",
      url: "/api/pools/pool-1/update",
      headers,
      payload: { updatedAt: "now" },
    });
    const negative = await app.inject({
      method: "POST",
      url: "/api/swaps/record",
      headers,
      payload: { poolId: "pool-1", amountIn: -1 },
    });
    expect(unknown.statusCode).toBe(400);
    expect(negative.statusCode).toBe(400);
    await app.close();
  });

  it("returns volume metrics and aggregate volume", async () => {
    state.pools.set("pool-1", { pool_id: "pool-1" });
    state.volumes.set("pool-1", {
      pool_id: "pool-1",
      volume_24h: "25",
      volume_7d: "25",
      total_volume: "25",
    });
    const app = await buildServer();
    expect(
      (await app.inject({ method: "GET", url: "/api/pools/pool-1/volume" }))
        .statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: "GET", url: "/api/volume/24h" })).json()
        .totalVolume24h,
    ).toBe(25);
    await app.close();
  });

  it("validates Stellar account IDs and proxies Horizon responses", async () => {
    const app = await buildServer();
    const validId = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    const valid = await app.inject({
      method: "GET",
      url: `/api/accounts/${validId}`,
    });
    const invalid = await app.inject({
      method: "GET",
      url: "/api/accounts/not-an-account",
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().accountId).toBe(validId);
    expect(invalid.statusCode).toBe(400);
    await app.close();
  });

  it("retries transient Horizon failures and does not retry not-found", async () => {
    const app = await buildServer({ horizonRetryDelayMs: 0 });
    const validId = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    state.accountFailures = 2;
    const retried = await app.inject({
      method: "GET",
      url: `/api/v1/accounts/${validId}`,
    });
    expect(retried.statusCode).toBe(200);
    expect(state.accountCalls).toBe(3);

    state.accountCalls = 0;
    const missing = await app.inject({
      method: "GET",
      url: `/api/v1/accounts/G${"B".repeat(55)}`,
    });
    expect(missing.statusCode).toBe(404);
    expect(state.accountCalls).toBe(1);
    await app.close();
  });

  it("rejects disallowed CORS origins and supports read not-found cases", async () => {
    const app = await buildServer({ corsOrigins: ["https://app.example"] });
    const cors = await app.inject({
      method: "GET",
      url: "/api/pools",
      headers: { origin: "https://evil.example" },
    });
    const missingVolume = await app.inject({
      method: "GET",
      url: "/api/pools/missing/volume",
    });
    const missingReserves = await app.inject({
      method: "GET",
      url: "/api/pools/missing/reserves",
    });
    expect(cors.statusCode).toBe(200);
    expect(cors.headers["access-control-allow-origin"]).toBeUndefined();
    expect(missingVolume.statusCode).toBe(404);
    expect(missingReserves.statusCode).toBe(404);
    await app.close();
  });

  it("disables mutation endpoints in production when no key is configured", async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    delete process.env.API_MUTATION_KEY;
    const app = await buildServer({ environment: "production" });
    state.pools.set("pool-1", { pool_id: "pool-1" });
    const update = await app.inject({
      method: "POST",
      url: "/api/pools/pool-1/update",
      payload: { reserveA: 10 },
    });
    const swap = await app.inject({
      method: "POST",
      url: "/api/swaps/record",
      payload: { poolId: "pool-1", amountIn: 10 },
    });
    expect(update.statusCode).toBe(503);
    expect(swap.statusCode).toBe(503);
    await app.close();
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });

  it("validates token fields and Horizon network failures", async () => {
    const app = await buildServer({
      mutationKey: "test-mutation-key-that-is-at-least-32-characters",
      horizonRetryDelayMs: 0,
    });
    state.pools.set("pool-1", {
      pool_id: "pool-1",
      token_a: "XLM",
      token_b: "USDC",
    });
    const headers = {
      authorization: "Bearer test-mutation-key-that-is-at-least-32-characters",
    };
    const emptyTokens = await app.inject({
      method: "POST",
      url: "/api/pools/pool-1/update",
      headers,
      payload: { tokenA: "" },
    });
    const unknownSwap = await app.inject({
      method: "POST",
      url: "/api/swaps/record",
      headers,
      payload: { poolId: "pool-1", amountIn: 1, extra: true },
    });
    state.accountError = new Error("Horizon unavailable");
    const networkFailure = await app.inject({
      method: "GET",
      url: "/api/accounts/GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    });
    expect(emptyTokens.statusCode).toBe(400);
    expect(unknownSwap.statusCode).toBe(400);
    expect(networkFailure.statusCode).toBe(500);
    expect(JSON.stringify(networkFailure.json())).not.toContain("stack");
    expect(state.accountCalls).toBe(3);
    await app.close();
  });

  it("uses the consistent JSON error envelope and paginates safely", async () => {
    const app = await buildServer();
    const missing = await app.inject({ method: "GET", url: "/unknown" });
    const invalidLimit = await app.inject({
      method: "GET",
      url: "/api/v1/pools?limit=1000",
    });
    expect(missing.json().error).toMatchObject({
      code: "NOT_FOUND",
      message: "Route not found",
    });
    expect(missing.json().error.requestId).toBeDefined();
    expect(invalidLimit.statusCode).toBe(400);
    expect(invalidLimit.json().error.code).toBe("VALIDATION_ERROR");
    await app.close();
  });

  it("applies rate limits and serves a generated OpenAPI document", async () => {
    const app = await buildServer({ rateLimitMax: 1 });
    const first = await app.inject({ method: "GET", url: "/health" });
    const limited = await app.inject({ method: "GET", url: "/health" });
    const docsApp = await buildServer();
    const openapi = await docsApp.inject({
      method: "GET",
      url: "/openapi.json",
    });
    expect(first.statusCode).toBe(200);
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe("RATE_LIMITED");
    expect(openapi.statusCode).toBe(200);
    expect(openapi.json().paths["/api/v1/pools"]).toBeDefined();
    await app.close();
    await docsApp.close();
  });
});
