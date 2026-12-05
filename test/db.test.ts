import { beforeEach, describe, expect, it, vi } from "vitest";

const pgState = vi.hoisted(() => ({
  released: 0,
  ended: 0,
  total: "25",
  rows: [] as unknown[],
}));

vi.mock("pg", () => {
  class MockPool {
    async connect() {
      return {
        query: vi.fn(async (sql: string) => {
          if (sql.includes("CREATE TABLE")) return { rows: [], rowCount: 0 };
          if (sql.includes("SELECT 1 FROM pools"))
            return {
              rows: pgState.rows.length ? [{}] : [],
              rowCount: pgState.rows.length,
            };
          if (sql.includes("RETURNING *"))
            return { rows: pgState.rows, rowCount: pgState.rows.length };
          if (sql.includes("SELECT * FROM pools"))
            return { rows: pgState.rows, rowCount: pgState.rows.length };
          if (sql.includes("SELECT * FROM volume_metrics"))
            return { rows: pgState.rows, rowCount: pgState.rows.length };
          if (sql.includes("COALESCE(SUM"))
            return { rows: [{ total: pgState.total }], rowCount: 1 };
          if (sql.includes("SELECT 1")) return { rows: [], rowCount: 0 };
          return { rows: pgState.rows, rowCount: pgState.rows.length };
        }),
        release: vi.fn(() => {
          pgState.released += 1;
        }),
      };
    }

    async query(sql: string) {
      if (sql.includes("COUNT(*)"))
        return {
          rows: [{ total_count: String(pgState.rows.length) }],
          rowCount: 1,
        };
      if (sql.includes("COALESCE(SUM"))
        return { rows: [{ total: pgState.total }], rowCount: 1 };
      if (sql.includes("SELECT * FROM pools"))
        return { rows: pgState.rows, rowCount: pgState.rows.length };
      if (sql.includes("SELECT * FROM volume_metrics"))
        return { rows: pgState.rows, rowCount: pgState.rows.length };
      if (sql.includes("RETURNING *"))
        return { rows: pgState.rows, rowCount: pgState.rows.length };
      return { rows: pgState.rows, rowCount: pgState.rows.length };
    }

    async end() {
      pgState.ended += 1;
    }
  }

  return { Pool: MockPool };
});

import {
  closePool,
  createPool,
  createVolumeMetrics,
  getAllPools,
  getPool,
  getTotalVolume24h,
  getVolumeMetrics,
  initializeDatabase,
  pingDatabase,
  NumericRangeError,
  PoolNotFoundError,
  recordSwap,
  updatePool,
} from "../src/db";

beforeEach(() => {
  pgState.released = 0;
  pgState.ended = 0;
  pgState.total = "25";
  pgState.rows = [];
});

describe("PostgreSQL database helpers", () => {
  it("initializes and pings the database", async () => {
    await initializeDatabase();
    await pingDatabase();
    expect(pgState.released).toBeGreaterThan(0);
  });

  it("creates and retrieves pools", async () => {
    pgState.rows = [{ pool_id: "pool-1", reserve_a: "100" }];
    const created = await createPool({
      poolId: "pool-1",
      tokenA: "XLM",
      tokenB: "USDC",
      reserveA: 100,
      reserveB: 200,
      totalLiquidity: 300,
      lpTokenSupply: 150,
    });
    expect(created.pool_id).toBe("pool-1");
    expect((await getPool("pool-1"))?.pool_id).toBe("pool-1");
    expect((await getAllPools(50, 0)).pools.length).toBe(1);
  });

  it("returns null for missing pools and volume metrics", async () => {
    pgState.rows = [];
    expect(await getPool("missing")).toBeNull();
    expect(await getVolumeMetrics("missing")).toBeNull();
  });

  it("updates only allowlisted fields", async () => {
    pgState.rows = [{ pool_id: "pool-1", reserve_a: "150" }];
    expect((await updatePool("pool-1", { reserveA: 150 })).reserve_a).toBe(
      "150",
    );
  });

  it("creates volume metrics and computes total", async () => {
    pgState.rows = [{ pool_id: "pool-1", volume_24h: "25" }];
    expect(
      (
        await createVolumeMetrics({
          poolId: "pool-1",
          volume24h: 25,
          volume7d: 25,
          totalVolume: 25,
        })
      ).pool_id,
    ).toBe("pool-1");
    expect(await getVolumeMetrics("pool-1")).not.toBeNull();
    expect(await getTotalVolume24h()).toBe(25);
  });

  it("records swaps for existing pools", async () => {
    pgState.rows = [{ pool_id: "pool-1" }];
    await expect(recordSwap("pool-1", 25)).resolves.toBeUndefined();
  });

  it("rejects swaps for missing pools", async () => {
    pgState.rows = [];
    await expect(recordSwap("missing", 25)).rejects.toBeInstanceOf(
      PoolNotFoundError,
    );
  });

  it("rejects empty updates and unsafe aggregate totals", async () => {
    await expect(updatePool("pool-1", {})).rejects.toBeInstanceOf(
      NumericRangeError,
    );
    pgState.total = "-1";
    await expect(getTotalVolume24h()).rejects.toBeInstanceOf(NumericRangeError);
  });

  it("closes the shared pool", async () => {
    await closePool();
    expect(pgState.ended).toBe(1);
  });
});
