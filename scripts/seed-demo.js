require("dotenv/config");

const { closePool, getSharedPool } = require("../dist/db.js");

const demoPool = {
  id: "demo-pool",
  tokenA: "DEMO-XLM",
  tokenB: "DEMO-USDC",
  reserveA: 120000,
  reserveB: 98000,
  totalLiquidity: 100000,
  lpTokenSupply: 100000,
  volume24h: 12500,
  volume7d: 48500,
  totalVolume: 91200,
};

async function seedDemoData() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.DEMO_DATA_ENABLED !== "true"
  ) {
    throw new Error(
      "Refusing to seed demo data in production without DEMO_DATA_ENABLED=true.",
    );
  }

  const client = await getSharedPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO pools (
         pool_id, token_a, token_b, reserve_a, reserve_b, total_liquidity, lp_token_supply
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (pool_id) DO UPDATE SET
         token_a = EXCLUDED.token_a,
         token_b = EXCLUDED.token_b,
         reserve_a = EXCLUDED.reserve_a,
         reserve_b = EXCLUDED.reserve_b,
         total_liquidity = EXCLUDED.total_liquidity,
         lp_token_supply = EXCLUDED.lp_token_supply,
         updated_at = CURRENT_TIMESTAMP`,
      [
        demoPool.id,
        demoPool.tokenA,
        demoPool.tokenB,
        demoPool.reserveA,
        demoPool.reserveB,
        demoPool.totalLiquidity,
        demoPool.lpTokenSupply,
      ],
    );
    await client.query(
      `INSERT INTO volume_metrics (pool_id, volume_24h, volume_7d, total_volume)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (pool_id) DO UPDATE SET
         volume_24h = EXCLUDED.volume_24h,
         volume_7d = EXCLUDED.volume_7d,
         total_volume = EXCLUDED.total_volume,
         updated_at = CURRENT_TIMESTAMP`,
      [
        demoPool.id,
        demoPool.volume24h,
        demoPool.volume7d,
        demoPool.totalVolume,
      ],
    );
    await client.query("COMMIT");
    console.log(`Seeded demo pool "${demoPool.id}".`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

seedDemoData()
  .catch((error) => {
    console.error(
      `Demo data seeding failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    process.exitCode = 1;
  })
  .finally(() =>
    closePool().catch((error) => {
      console.error(
        `Database pool shutdown failed: ${error instanceof Error ? error.message : "unknown error"}`,
      );
      process.exitCode = 1;
    }),
  );
