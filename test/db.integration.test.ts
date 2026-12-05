import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closePool,
  createPool,
  getAllPools,
  getPool,
  getSharedPool,
  getVolumeMetrics,
  initializeDatabase,
  recordSwap,
  updatePool,
} from "../src/db";

const poolId = `integration-${randomUUID()}`;

describe.skipIf(!process.env.DB_INTEGRATION_TEST)(
  "PostgreSQL integration",
  () => {
    beforeAll(async () => {
      if (!process.env.DB_INTEGRATION_TEST) {
        throw new Error(
          "DB_INTEGRATION_TEST must be set to run PostgreSQL integration tests",
        );
      }
      await initializeDatabase();
    });

    afterAll(async () => {
      try {
        await getSharedPool().query("DELETE FROM pools WHERE pool_id = $1", [
          poolId,
        ]);
      } finally {
        await closePool();
      }
    });

    it("creates, pages, updates, and records a swap in PostgreSQL", async () => {
      await createPool({
        poolId,
        tokenA: "XLM",
        tokenB: "USDC",
        reserveA: 1000,
        reserveB: 2000,
        totalLiquidity: 3000,
        lpTokenSupply: 1000,
      });
      expect((await getPool(poolId))?.pool_id).toBe(poolId);

      const page = await getAllPools(1, 0);
      expect(page.pools.length).toBeLessThanOrEqual(1);
      expect(BigInt(page.totalCount)).toBeGreaterThan(0n);

      const updated = await updatePool(poolId, { reserveA: 1100 });
      expect(updated.reserve_a).toBe("1100");

      await recordSwap(poolId, 17);
      const volume = await getVolumeMetrics(poolId);
      expect(volume?.volume_24h).toBe("17");
      expect(volume?.total_volume).toBe("17");
    });
  },
);
