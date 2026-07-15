import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { Server, IncomingMessage, ServerResponse } from 'http';
import { Horizon } from '@stellar/stellar-sdk';
import { initializeDatabase, createPool, getPool, getAllPools, updatePool, createVolumeMetrics, getVolumeMetrics, recordSwap, getTotalVolume24h } from './db';

const fastify: Fastify.FastifyInstance<Server, IncomingMessage, ServerResponse> = Fastify({
  logger: true,
});

// Register CORS
fastify.register(cors, {
  origin: '*',
});

// Register WebSocket
fastify.register(websocket);

// Stellar Horizon configuration
const HORIZON_URL = process.env.HORIZON_URL || 'https://horizon-testnet.stellar.org';
const server = new Horizon.Server(HORIZON_URL);

// WebSocket connection for real-time updates
fastify.register(async function (fastify) {
  fastify.get('/ws', { websocket: true }, (connection, req) => {
    connection.socket.send(JSON.stringify({ type: 'connected', message: 'WebSocket connected' }));

    connection.socket.on('message', (message: string) => {
      try {
        const data = JSON.parse(message.toString());
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    });

    connection.socket.on('close', () => {
      console.log('WebSocket connection closed');
    });
  });
});

const broadcastUpdate = (type: string, data: any) => {
  fastify.websocketServer.clients.forEach((client: any) => {
    if (client.readyState === 1) {
      client.send(JSON.stringify({ type, data }));
    }
  });
};

// Health check endpoint
fastify.get('/health', async (request, reply) => {
  return { status: 'ok', timestamp: new Date().toISOString() };
});

// Get all pools
fastify.get('/api/pools', async (request, reply) => {
  const pools = await getAllPools();
  return { pools, count: pools.length };
});

// Get specific pool metrics
fastify.get<{ Params: { poolId: string } }>(
  '/api/pools/:poolId',
  async (request, reply) => {
    const { poolId } = request.params;
    const pool = await getPool(poolId);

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
    const volume = await getVolumeMetrics(poolId);

    if (!volume) {
      reply.code(404).send({ error: 'Volume metrics not found' });
      return;
    }

    return volume;
  }
);

// Get 24h trading volume across all pools
fastify.get('/api/volume/24h', async (request, reply) => {
  const totalVolume24h = await getTotalVolume24h();
  return { totalVolume24h, timestamp: new Date().toISOString() };
});

// Get pool reserves
fastify.get<{ Params: { poolId: string } }>(
  '/api/pools/:poolId/reserves',
  async (request, reply) => {
    const { poolId } = request.params;
    const pool = await getPool(poolId);

    if (!pool) {
      reply.code(404).send({ error: 'Pool not found' });
      return;
    }

    return {
      reserveA: pool.reserve_a,
      reserveB: pool.reserve_b,
      lastUpdated: pool.updated_at,
    };
  }
);

// Update pool metrics
fastify.post<{ Body: any }>(
  '/api/pools/:poolId/update',
  async (request, reply) => {
    const { poolId } = request.params;
    const updates = request.body;

    const updatedPool = await updatePool(poolId, updates);
    broadcastUpdate('pool_update', updatedPool);
    return updatedPool;
  }
);

// Record a swap
fastify.post<{
  Body: { poolId: string; amountIn: number; amountOut: number };
}>('/api/swaps/record', async (request, reply) => {
  const { poolId, amountIn } = request.body;

  await recordSwap(poolId, amountIn);
  broadcastUpdate('swap_recorded', { poolId, amountIn });

  return { success: true };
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
    await initializeDatabase();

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
