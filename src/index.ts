import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server, IncomingMessage, ServerResponse } from 'http';
import { Horizon } from '@stellar/stellar-sdk';

const fastify: Fastify.FastifyInstance<Server, IncomingMessage, ServerResponse> = Fastify({
  logger: true,
});

// Register CORS
fastify.register(cors, {
  origin: '*',
});

// Stellar Horizon configuration
const HORIZON_URL = process.env.HORIZON_URL || 'https://horizon-testnet.stellar.org';
const server = new Horizon.Server(HORIZON_URL);

// In-memory storage for metrics (in production, use a database)
interface PoolMetrics {
  poolId: string;
  tokenA: string;
  tokenB: string;
  reserveA: number;
  reserveB: number;
  totalLiquidity: number;
  lpTokenSupply: number;
  lastUpdated: Date;
}

interface VolumeMetrics {
  poolId: string;
  volume24h: number;
  volume7d: number;
  totalVolume: number;
  lastUpdated: Date;
}

const poolMetrics: Map<string, PoolMetrics> = new Map();
const volumeMetrics: Map<string, VolumeMetrics> = new Map();

// Initialize with sample data
function initializeSampleData() {
  const samplePool: PoolMetrics = {
    poolId: 'GAMMPOOL123456789',
    tokenA: 'XLM',
    tokenB: 'USDC',
    reserveA: 1000000,
    reserveB: 500000,
    totalLiquidity: 1500000,
    lpTokenSupply: 707106,
    lastUpdated: new Date(),
  };

  const sampleVolume: VolumeMetrics = {
    poolId: 'GAMMPOOL123456789',
    volume24h: 250000,
    volume7d: 1500000,
    totalVolume: 10000000,
    lastUpdated: new Date(),
  };

  poolMetrics.set(samplePool.poolId, samplePool);
  volumeMetrics.set(sampleVolume.poolId, sampleVolume);
}

// Health check endpoint
fastify.get('/health', async (request, reply) => {
  return { status: 'ok', timestamp: new Date().toISOString() };
});

// Get all pools
fastify.get('/api/pools', async (request, reply) => {
  const pools = Array.from(poolMetrics.values());
  return { pools, count: pools.length };
});

// Get specific pool metrics
fastify.get<{ Params: { poolId: string } }>(
  '/api/pools/:poolId',
  async (request, reply) => {
    const { poolId } = request.params;
    const pool = poolMetrics.get(poolId);

    if (!pool) {
      reply.code(404).send({ error: 'Pool not found' });
      return;
    }

    return pool;
  }
);

// Get volume metrics for a pool
fastify.get<{ Params: { poolId: string } }>(
  '/api/pools/:poolId/volume',
  async (request, reply) => {
    const { poolId } = request.params;
    const volume = volumeMetrics.get(poolId);

    if (!volume) {
      reply.code(404).send({ error: 'Volume metrics not found' });
      return;
    }

    return volume;
  }
);

// Get 24h trading volume across all pools
fastify.get('/api/volume/24h', async (request, reply) => {
  let totalVolume24h = 0;
  volumeMetrics.forEach((metrics) => {
    totalVolume24h += metrics.volume24h;
  });

  return { totalVolume24h, timestamp: new Date().toISOString() };
});

// Get pool reserves
fastify.get<{ Params: { poolId: string } }>(
  '/api/pools/:poolId/reserves',
  async (request, reply) => {
    const { poolId } = request.params;
    const pool = poolMetrics.get(poolId);

    if (!pool) {
      reply.code(404).send({ error: 'Pool not found' });
      return;
    }

    return {
      reserveA: pool.reserveA,
      reserveB: pool.reserveB,
      lastUpdated: pool.lastUpdated,
    };
  }
);

// Update pool metrics (simulated - in production, this would be triggered by blockchain events)
fastify.post<{ Body: PoolMetrics }>(
  '/api/pools/:poolId/update',
  async (request, reply) => {
    const { poolId } = request.params;
    const updates = request.body;

    const existingPool = poolMetrics.get(poolId);
    if (existingPool) {
      const updatedPool = {
        ...existingPool,
        ...updates,
        lastUpdated: new Date(),
      };
      poolMetrics.set(poolId, updatedPool);
      return updatedPool;
    }

    const newPool = {
      ...updates,
      lastUpdated: new Date(),
    };
    poolMetrics.set(poolId, newPool);
    return newPool;
  }
);

// Record a swap (simulated volume tracking)
fastify.post<{
  Body: { poolId: string; amountIn: number; amountOut: number };
}>('/api/swaps/record', async (request, reply) => {
  const { poolId, amountIn, amountOut } = request.body;

  let volume = volumeMetrics.get(poolId);
  if (!volume) {
    volume = {
      poolId,
      volume24h: 0,
      volume7d: 0,
      totalVolume: 0,
      lastUpdated: new Date(),
    };
  }

  volume.volume24h += amountIn;
  volume.volume7d += amountIn;
  volume.totalVolume += amountIn;
  volume.lastUpdated = new Date();

  volumeMetrics.set(poolId, volume);

  return { success: true, volume };
});

// Get Stellar account information
fastify.get<{ Params: { accountId: string } }>(
  '/api/accounts/:accountId',
  async (request, reply) => {
    const { accountId } = request.params;

    try {
      const account = await server.loadAccount(accountId);
      return {
        accountId: account.accountId(),
        sequence: account.sequence(),
        balances: account.balances(),
      };
    } catch (error) {
      reply.code(404).send({ error: 'Account not found' });
      return;
    }
  }
);

// Start the server
const start = async () => {
  try {
    initializeSampleData();

    const port = parseInt(process.env.PORT || '3000', 10);
    const host = process.env.HOST || '0.0.0.0';

    await fastify.listen({ port, host });
    console.log(`Blocksmith-forge Backend API running on http://${host}:${port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
