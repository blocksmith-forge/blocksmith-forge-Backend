import { Server, IncomingMessage, ServerResponse } from "node:http";
import Fastify, {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import rateLimit from "@fastify/rate-limit";
import { Horizon } from "@stellar/stellar-sdk";
import {
  closePool,
  getAllPools,
  getPool,
  getTotalVolume24h,
  getVolumeMetrics,
  pingDatabase,
  PoolNotFoundError,
  recordSwap,
  updatePool,
} from "./db";

/** Runtime configuration for building a server. */
export interface ServerOptions {
  horizonUrl?: string;
  mutationKey?: string;
  corsOrigins?: string[];
}

/** JSON shape returned by a pool update. */
export interface PoolUpdateBody {
  tokenA?: string;
  tokenB?: string;
  reserveA?: number;
  reserveB?: number;
  totalLiquidity?: number;
  lpTokenSupply?: number;
}

/** JSON shape required to record a swap. */
export interface SwapBody {
  poolId: string;
  amountIn: number;
  amountOut?: number;
}

const POOL_ID_PATTERN = /^[A-Za-z0-9_-]{1,255}$/;
const STELLAR_ACCOUNT_PATTERN = /^G[A-Z2-7]{55}$/;
const MAX_SAFE_AMOUNT = Number.MAX_SAFE_INTEGER;

function assertPoolId(poolId: unknown): asserts poolId is string {
  if (typeof poolId !== "string" || !POOL_ID_PATTERN.test(poolId)) {
    throw new Error("Invalid poolId");
  }
}

function parseSafeNonNegativeInteger(
  value: unknown,
  fieldName: string,
): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative safe integer`);
  }
  if (value > MAX_SAFE_AMOUNT) throw new Error(`${fieldName} is too large`);
  return value;
}

function validateUpdateBody(body: unknown): PoolUpdateBody {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Invalid update body");
  const input = body as Record<string, unknown>;
  const allowed = new Set([
    "tokenA",
    "tokenB",
    "reserveA",
    "reserveB",
    "totalLiquidity",
    "lpTokenSupply",
  ]);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) throw new Error(`Unknown update field: ${key}`);
  }
  if (Object.keys(input).length === 0)
    throw new Error("Update body must not be empty");
  const result: PoolUpdateBody = {};
  if ("tokenA" in input) {
    if (
      typeof input.tokenA !== "string" ||
      input.tokenA.length === 0 ||
      input.tokenA.length > 255
    ) {
      throw new Error("tokenA must be a non-empty string");
    }
    result.tokenA = input.tokenA;
  }
  if ("tokenB" in input) {
    if (
      typeof input.tokenB !== "string" ||
      input.tokenB.length === 0 ||
      input.tokenB.length > 255
    ) {
      throw new Error("tokenB must be a non-empty string");
    }
    result.tokenB = input.tokenB;
  }
  for (const [key, fieldName] of [
    ["reserveA", "reserveA"],
    ["reserveB", "reserveB"],
    ["totalLiquidity", "totalLiquidity"],
    ["lpTokenSupply", "lpTokenSupply"],
  ] as const) {
    if (key in input)
      result[key] = parseSafeNonNegativeInteger(input[key], fieldName);
  }
  return result;
}

function validateSwapBody(body: unknown): SwapBody {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Invalid swap body");
  const input = body as Record<string, unknown>;
  const allowed = new Set(["poolId", "amountIn", "amountOut"]);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) throw new Error(`Unknown swap field: ${key}`);
  }
  assertPoolId(input.poolId);
  const amountIn = parseSafeNonNegativeInteger(input.amountIn, "amountIn");
  const amountOut =
    input.amountOut === undefined
      ? undefined
      : parseSafeNonNegativeInteger(input.amountOut, "amountOut");
  return {
    poolId: input.poolId,
    amountIn,
    ...(amountOut !== undefined ? { amountOut } : {}),
  };
}

/** Build a Fastify application without starting a listener. */
export function buildServer(
  options: ServerOptions = {},
): FastifyInstance<Server, IncomingMessage, ServerResponse> {
  const app = Fastify({ logger: true });
  const horizonUrl =
    options.horizonUrl ??
    process.env.HORIZON_URL ??
    "https://horizon-testnet.stellar.org";
  const horizon = new Horizon.Server(horizonUrl);
  const corsOrigins =
    options.corsOrigins ??
    (process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(",")
          .map((origin) => origin.trim())
          .filter(Boolean)
      : ["http://localhost:3000"]);

  app.register(cors, {
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) callback(null, true);
      else callback(new Error("Origin not allowed"), false);
    },
  });
  app.register(websocket);
  app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
  });

  app.setErrorHandler((error, request, reply) => {
    const message =
      error instanceof Error ? error.message : "Internal server error";
    const statusCode =
      error instanceof PoolNotFoundError
        ? 404
        : error instanceof Error &&
            /Invalid|Unknown|must|too large|empty/.test(message)
          ? 400
          : 500;
    if (statusCode >= 500)
      request.log.error({ err: error }, "Unhandled request error");
    reply.code(statusCode).send({
      error: statusCode >= 500 ? "Internal server error" : message,
    });
  });

  app.get("/health", async () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
  }));
  app.get("/ready", async () => {
    await pingDatabase();
    return { status: "ready", timestamp: new Date().toISOString() };
  });

  app.get("/api/pools", async () => {
    const pools = await getAllPools();
    return { pools, count: pools.length };
  });

  app.get<{ Params: { poolId: string } }>(
    "/api/pools/:poolId",
    async (request, reply) => {
      assertPoolId(request.params.poolId);
      const pool = await getPool(request.params.poolId);
      if (!pool) {
        reply.code(404).send({ error: "Pool not found" });
        return;
      }
      return pool;
    },
  );

  app.get<{ Params: { poolId: string } }>(
    "/api/pools/:poolId/volume",
    async (request, reply) => {
      assertPoolId(request.params.poolId);
      const volume = await getVolumeMetrics(request.params.poolId);
      if (!volume) {
        reply.code(404).send({ error: "Volume metrics not found" });
        return;
      }
      return volume;
    },
  );

  app.get("/api/volume/24h", async () => ({
    totalVolume24h: await getTotalVolume24h(),
    timestamp: new Date().toISOString(),
  }));

  app.get<{ Params: { poolId: string } }>(
    "/api/pools/:poolId/reserves",
    async (request, reply) => {
      assertPoolId(request.params.poolId);
      const pool = await getPool(request.params.poolId);
      if (!pool) {
        reply.code(404).send({ error: "Pool not found" });
        return;
      }
      return {
        reserveA: pool.reserve_a,
        reserveB: pool.reserve_b,
        lastUpdated: pool.updated_at,
      };
    },
  );

  function requireMutationKey(
    request: FastifyRequest,
    reply: FastifyReply,
  ): boolean {
    const mutationKey = options.mutationKey ?? process.env.API_MUTATION_KEY;
    if (!mutationKey) return false;
    const authorization = request.headers.authorization;
    if (authorization !== `Bearer ${mutationKey}`) {
      reply.code(401).send({ error: "Unauthorized" });
      return false;
    }
    return true;
  }

  app.post<{ Params: { poolId: string }; Body: PoolUpdateBody }>(
    "/api/pools/:poolId/update",
    async (request, reply) => {
      if (!options.mutationKey && !process.env.API_MUTATION_KEY) {
        if (process.env.NODE_ENV === "production") {
          reply.code(503).send({ error: "Mutation API is not configured" });
          return;
        }
      } else if (!requireMutationKey(request, reply)) return;
      assertPoolId(request.params.poolId);
      const updates = validateUpdateBody(request.body);
      try {
        const updated = await updatePool(request.params.poolId, updates);
        broadcastUpdate(app, "pool_update", updated);
        return updated;
      } catch (error) {
        if (error instanceof PoolNotFoundError) throw error;
        throw error;
      }
    },
  );

  app.post<{ Body: SwapBody }>("/api/swaps/record", async (request, reply) => {
    if (!options.mutationKey && !process.env.API_MUTATION_KEY) {
      if (process.env.NODE_ENV === "production") {
        reply.code(503).send({ error: "Mutation API is not configured" });
        return;
      }
    } else if (!requireMutationKey(request, reply)) return;
    const body = validateSwapBody(request.body);
    await recordSwap(body.poolId, body.amountIn);
    broadcastUpdate(app, "swap_recorded", {
      poolId: body.poolId,
      amountIn: body.amountIn,
    });
    return { success: true };
  });

  app.get<{ Params: { accountId: string } }>(
    "/api/accounts/:accountId",
    async (request, reply) => {
      if (!STELLAR_ACCOUNT_PATTERN.test(request.params.accountId)) {
        reply.code(400).send({ error: "Invalid Stellar account ID" });
        return;
      }
      try {
        const account = await horizon
          .accounts()
          .accountId(request.params.accountId)
          .call();
        return {
          accountId: account.account_id,
          sequence: account.sequence,
          balances: account.balances,
        };
      } catch (error) {
        const status = (error as { response?: { status?: number } }).response
          ?.status;
        if (status === 404) {
          reply.code(404).send({ error: "Account not found" });
          return;
        }
        throw error;
      }
    },
  );

  app.register(async (scope) => {
    scope.get("/ws", { websocket: true }, (socket) => {
      socket.send(
        JSON.stringify({ type: "connected", message: "WebSocket connected" }),
      );
    });
  });

  app.addHook("onClose", async () => {
    await closePool();
  });
  return app;
}

/** Broadcast an event to all open WebSocket clients. */
export function broadcastUpdate(
  app: FastifyInstance<Server, IncomingMessage, ServerResponse>,
  type: string,
  data: unknown,
): void {
  const websocketServer = (
    app as FastifyInstance & {
      websocketServer?: {
        clients: Set<{ readyState: number; send(payload: string): void }>;
      };
    }
  ).websocketServer;
  if (!websocketServer) return;
  const payload = JSON.stringify({ type, data });
  websocketServer.clients.forEach((client) => {
    if (client.readyState === 1) client.send(payload);
  });
}
