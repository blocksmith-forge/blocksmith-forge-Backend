import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'blocksmith_forge',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

export async function initializeDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS pools (
        id SERIAL PRIMARY KEY,
        pool_id VARCHAR(255) UNIQUE NOT NULL,
        token_a VARCHAR(255) NOT NULL,
        token_b VARCHAR(255) NOT NULL,
        reserve_a BIGINT DEFAULT 0,
        reserve_b BIGINT DEFAULT 0,
        total_liquidity BIGINT DEFAULT 0,
        lp_token_supply BIGINT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS volume_metrics (
        id SERIAL PRIMARY KEY,
        pool_id VARCHAR(255) UNIQUE NOT NULL,
        volume_24h BIGINT DEFAULT 0,
        volume_7d BIGINT DEFAULT 0,
        total_volume BIGINT DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_pools_pool_id ON pools(pool_id);
      CREATE INDEX IF NOT EXISTS idx_volume_pool_id ON volume_metrics(pool_id);
    `);

    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function createPool(pool: any) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      `INSERT INTO pools (pool_id, token_a, token_b, reserve_a, reserve_b, total_liquidity, lp_token_supply)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (pool_id) DO UPDATE SET
         reserve_a = EXCLUDED.reserve_a,
         reserve_b = EXCLUDED.reserve_b,
         total_liquidity = EXCLUDED.total_liquidity,
         lp_token_supply = EXCLUDED.lp_token_supply,
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [pool.poolId, pool.tokenA, pool.tokenB, pool.reserveA, pool.reserveB, pool.totalLiquidity, pool.lpTokenSupply]
    );
    return result.rows[0];
  } finally {
    client.release();
  }
}

export async function getPool(poolId: string) {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT * FROM pools WHERE pool_id = $1', [poolId]);
    return result.rows[0] || null;
  } finally {
    client.release();
  }
}

export async function getAllPools() {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT * FROM pools ORDER BY created_at DESC');
    return result.rows;
  } finally {
    client.release();
  }
}

export async function updatePool(poolId: string, updates: any) {
  const client = await pool.connect();
  try {
    const setClause = Object.keys(updates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    const values = Object.values(updates);
    const result = await client.query(
      `UPDATE pools SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE pool_id = $1 RETURNING *`,
      [poolId, ...values]
    );
    return result.rows[0];
  } finally {
    client.release();
  }
}

export async function createVolumeMetrics(metrics: any) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      `INSERT INTO volume_metrics (pool_id, volume_24h, volume_7d, total_volume)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (pool_id) DO UPDATE SET
         volume_24h = EXCLUDED.volume_24h,
         volume_7d = EXCLUDED.volume_7d,
         total_volume = EXCLUDED.total_volume,
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [metrics.poolId, metrics.volume24h, metrics.volume7d, metrics.totalVolume]
    );
    return result.rows[0];
  } finally {
    client.release();
  }
}

export async function getVolumeMetrics(poolId: string) {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT * FROM volume_metrics WHERE pool_id = $1', [poolId]);
    return result.rows[0] || null;
  } finally {
    client.release();
  }
}

export async function recordSwap(poolId: string, amount: number) {
  const client = await pool.connect();
  try {
    await client.query(
      `INSERT INTO volume_metrics (pool_id, volume_24h, volume_7d, total_volume)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (pool_id) DO UPDATE SET
         volume_24h = volume_metrics.volume_24h + $2,
         volume_7d = volume_metrics.volume_7d + $3,
         total_volume = volume_metrics.total_volume + $4,
         updated_at = CURRENT_TIMESTAMP`,
      [poolId, amount, amount, amount]
    );
  } finally {
    client.release();
  }
}

export async function getTotalVolume24h() {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT COALESCE(SUM(volume_24h), 0) as total FROM volume_metrics');
    return parseInt(result.rows[0].total);
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}
