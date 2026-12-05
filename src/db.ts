import { Pool, PoolConfig } from "pg";
import { config } from "./config";

/** A database pool row describing an AMM pool. */
export interface PoolRow {
  id: number;
  pool_id: string;
  token_a: string;
  token_b: string;
  reserve_a: string;
  reserve_b: string;
  total_liquidity: string;
  lp_token_supply: string;
  created_at: Date;
  updated_at: Date;
}

/** A database pool row describing a pool's trading volume. */
export interface VolumeRow {
  id: number;
  pool_id: string;
  volume_24h: string;
  volume_7d: string;
  total_volume: string;
  updated_at: Date;
}

/** Input for creating or updating a pool. */
export interface PoolInput {
  poolId: string;
  tokenA: string;
  tokenB: string;
  reserveA: number;
  reserveB: number;
  totalLiquidity: number;
  lpTokenSupply: number;
}

/** Input for creating pool volume metrics. */
export interface VolumeInput {
  poolId: string;
  volume24h: number;
  volume7d: number;
  totalVolume: number;
}

/** Public fields accepted by the pool update endpoint. */
export interface PoolUpdate {
  tokenA?: string;
  tokenB?: string;
  reserveA?: number;
  reserveB?: number;
  totalLiquidity?: number;
  lpTokenSupply?: number;
}

/** A bounded page of pool rows. */
export interface PoolPage {
  pools: PoolRow[];
  totalCount: string;
}

/** Database error raised when a requested pool does not exist. */
export class PoolNotFoundError extends Error {
  constructor(poolId: string) {
    super(`Pool not found: ${poolId}`);
    this.name = "PoolNotFoundError";
  }
}

/** Database error raised when a numeric value is outside supported bounds. */
export class NumericRangeError extends Error {
  constructor() {
    super("Numeric value is outside the supported range");
    this.name = "NumericRangeError";
  }
}

const poolConfig: PoolConfig = {
  host: config.DB_HOST,
  port: config.DB_PORT,
  database: config.DB_NAME,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  ssl: config.dbSsl ? { rejectUnauthorized: true } : undefined,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
};

const pool = new Pool(poolConfig);
const allowedUpdates: Record<keyof PoolUpdate, string> = {
  tokenA: "token_a",
  tokenB: "token_b",
  reserveA: "reserve_a",
  reserveB: "reserve_b",
  totalLiquidity: "total_liquidity",
  lpTokenSupply: "lp_token_supply",
};

/** Return the shared PostgreSQL pool. */
export function getSharedPool(): Pool {
  return pool;
}

/** Initialize database tables and constraints. */
export async function initializeDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TABLE IF NOT EXISTS pools (
        id SERIAL PRIMARY KEY,
        pool_id VARCHAR(255) UNIQUE NOT NULL,
        token_a VARCHAR(255) NOT NULL,
        token_b VARCHAR(255) NOT NULL,
        reserve_a NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (reserve_a >= 0),
        reserve_b NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (reserve_b >= 0),
        total_liquidity NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (total_liquidity >= 0),
        lp_token_supply NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (lp_token_supply >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS volume_metrics (
        id SERIAL PRIMARY KEY,
        pool_id VARCHAR(255) UNIQUE NOT NULL REFERENCES pools(pool_id) ON DELETE CASCADE,
        volume_24h NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (volume_24h >= 0),
        volume_7d NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (volume_7d >= 0),
        total_volume NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (total_volume >= 0),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(
      "CREATE INDEX IF NOT EXISTS idx_pools_pool_id ON pools(pool_id)",
    );
    await client.query(
      "CREATE INDEX IF NOT EXISTS idx_volume_pool_id ON volume_metrics(pool_id)",
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Verify that the PostgreSQL connection is usable. */
export async function pingDatabase(): Promise<void> {
  await pool.query("SELECT 1");
}

/** Create or replace a pool record. */
export async function createPool(input: PoolInput): Promise<PoolRow> {
  const client = await pool.connect();
  try {
    const result = await client.query<PoolRow>(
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
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [
        input.poolId,
        input.tokenA,
        input.tokenB,
        input.reserveA,
        input.reserveB,
        input.totalLiquidity,
        input.lpTokenSupply,
      ],
    );
    return result.rows[0];
  } finally {
    client.release();
  }
}

/** Find a pool by stable pool identifier. */
export async function getPool(poolId: string): Promise<PoolRow | null> {
  const result = await pool.query<PoolRow>(
    "SELECT * FROM pools WHERE pool_id = $1",
    [poolId],
  );
  return result.rows[0] ?? null;
}

/** Get a stable, bounded pool page and total count. */
export async function getAllPools(
  limit: number,
  offset: number,
): Promise<PoolPage> {
  const [poolsResult, countResult] = await Promise.all([
    pool.query<PoolRow>(
      "SELECT * FROM pools ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2",
      [limit, offset],
    ),
    pool.query<{ total_count: string }>(
      "SELECT COUNT(*)::text AS total_count FROM pools",
    ),
  ]);
  return {
    pools: poolsResult.rows,
    totalCount: countResult.rows[0].total_count,
  };
}

/** Update only allowlisted pool fields. */
export async function updatePool(
  poolId: string,
  updates: PoolUpdate,
): Promise<PoolRow> {
  const entries = Object.entries(updates).filter(
    (entry): entry is [keyof PoolUpdate, number | string] =>
      entry[1] !== undefined,
  );
  if (entries.length === 0) throw new NumericRangeError();

  const setClauses: string[] = [];
  const values: Array<number | string> = [];
  for (const [apiKey, value] of entries) {
    const column = allowedUpdates[apiKey];
    if (!column) throw new NumericRangeError();
    setClauses.push(`${column} = $${values.length + 2}`);
    values.push(value);
  }

  const result = await pool.query<PoolRow>(
    `UPDATE pools SET ${setClauses.join(", ")}, updated_at = CURRENT_TIMESTAMP
     WHERE pool_id = $1 RETURNING *`,
    [poolId, ...values],
  );
  if (!result.rows[0]) throw new PoolNotFoundError(poolId);
  return result.rows[0];
}

/** Create or replace volume metrics for a pool. */
export async function createVolumeMetrics(
  input: VolumeInput,
): Promise<VolumeRow> {
  const result = await pool.query<VolumeRow>(
    `INSERT INTO volume_metrics (pool_id, volume_24h, volume_7d, total_volume)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (pool_id) DO UPDATE SET
       volume_24h = EXCLUDED.volume_24h,
       volume_7d = EXCLUDED.volume_7d,
       total_volume = EXCLUDED.total_volume,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [input.poolId, input.volume24h, input.volume7d, input.totalVolume],
  );
  return result.rows[0];
}

/** Find volume metrics for a pool. */
export async function getVolumeMetrics(
  poolId: string,
): Promise<VolumeRow | null> {
  const result = await pool.query<VolumeRow>(
    "SELECT * FROM volume_metrics WHERE pool_id = $1",
    [poolId],
  );
  return result.rows[0] ?? null;
}

/** Record a swap amount atomically in 24h, 7d, and total volume counters. */
export async function recordSwap(
  poolId: string,
  amount: number,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const poolResult = await client.query(
      "SELECT 1 FROM pools WHERE pool_id = $1",
      [poolId],
    );
    if (poolResult.rowCount === 0) throw new PoolNotFoundError(poolId);
    await client.query(
      `INSERT INTO volume_metrics (pool_id, volume_24h, volume_7d, total_volume)
       VALUES ($1, $2, $2, $2)
       ON CONFLICT (pool_id) DO UPDATE SET
         volume_24h = CASE
           WHEN volume_metrics.updated_at < NOW() - INTERVAL '24 hours'
           THEN $2
           ELSE volume_metrics.volume_24h + $2
         END,
         volume_7d = CASE
           WHEN volume_metrics.updated_at < NOW() - INTERVAL '7 days'
           THEN $2
           ELSE volume_metrics.volume_7d + $2
         END,
         total_volume = volume_metrics.total_volume + $2,
         updated_at = CURRENT_TIMESTAMP`,
      [poolId, amount],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Get aggregate 24-hour trading volume. */
export async function getTotalVolume24h(): Promise<number> {
  const result = await pool.query<{ total: string }>(
    "SELECT COALESCE(SUM(volume_24h), 0)::text AS total FROM volume_metrics",
  );
  const total = Number(result.rows[0].total);
  if (!Number.isSafeInteger(total) || total < 0) throw new NumericRangeError();
  return total;
}

/** End the shared PostgreSQL pool. */
export async function closePool(): Promise<void> {
  await pool.end();
}
