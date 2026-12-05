import { timingSafeEqual } from "node:crypto";
import { IncomingMessage, Server, ServerResponse } from "node:http";
import Fastify, {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import websocket from "@fastify/websocket";
import { Horizon, StrKey } from "@stellar/stellar-sdk";
import { z, ZodError, ZodType } from "zod";
import { config } from "./config";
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

/** Runtime configuration for building the API. */
export interface ServerOptions {
  horizonUrl?: string;
  mutationKey?: string;
  corsOrigins?: string[];
  environment?: "development" | "test" | "production";
  horizonRetryDelayMs?: number;
  rateLimitMax?: number;
}

/** JSON shape accepted by the pool update endpoint. */
export interface PoolUpdateBody {
  tokenA?: string;
  tokenB?: string;
  reserveA?: number;
  reserveB?: number;
  totalLiquidity?: number;
  lpTokenSupply?: number;
}

/** JSON shape accepted by the swap-recording endpoint. */
export interface SwapBody {
  poolId: string;
  amountIn: number;
  amountOut?: number;
}

class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const poolIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,255}$/);
const nonNegativeInteger = z.number().int().safe().nonnegative();
const positiveInteger = z.number().int().safe().positive();
const accountIdSchema = z
  .string()
  .refine(
    (value) => StrKey.isValidEd25519PublicKey(value),
    "Invalid account ID",
  );
const poolParamsSchema = z.object({ poolId: poolIdSchema }).strict();
const accountParamsSchema = z.object({ accountId: accountIdSchema }).strict();
const paginationSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  })
  .strict();
const updateBodySchema = z
  .object({
    tokenA: z.string().min(1).max(255).optional(),
    tokenB: z.string().min(1).max(255).optional(),
    reserveA: nonNegativeInteger.optional(),
    reserveB: nonNegativeInteger.optional(),
    totalLiquidity: nonNegativeInteger.optional(),
    lpTokenSupply: nonNegativeInteger.optional(),
  })
  .strict()
  .refine(
    (body) => Object.keys(body).length > 0,
    "Update body must not be empty",
  );
const swapBodySchema = z
  .object({
    poolId: poolIdSchema,
    amountIn: positiveInteger,
    amountOut: positiveInteger.optional(),
  })
  .strict();

const ERROR_SCHEMA = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message", "requestId"],
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        requestId: { type: "string" },
      },
    },
  },
};

const POOL_ID_PARAM_SCHEMA = {
  type: "object",
  required: ["poolId"],
  properties: { poolId: { type: "string", pattern: "^[A-Za-z0-9_-]{1,255}$" } },
};

const POOL_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "integer" },
    pool_id: { type: "string" },
    token_a: { type: "string" },
    token_b: { type: "string" },
    reserve_a: { type: "string" },
    reserve_b: { type: "string" },
    total_liquidity: { type: "string" },
    lp_token_supply: { type: "string" },
    created_at: { type: "string", format: "date-time" },
    updated_at: { type: "string", format: "date-time" },
  },
};

const VOLUME_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "integer" },
    pool_id: { type: "string" },
    volume_24h: { type: "string" },
    volume_7d: { type: "string" },
    total_volume: { type: "string" },
    updated_at: { type: "string", format: "date-time" },
  },
};

const RESERVES_SCHEMA = {
  type: "object",
  properties: {
    reserveA: { type: "string" },
    reserveB: { type: "string" },
    lastUpdated: { type: "string", format: "date-time" },
  },
};

const ACCOUNT_SCHEMA = {
  type: "object",
  properties: {
    accountId: { type: "string" },
    sequence: { type: "string" },
    balances: {
      type: "array",
      items: { type: "object", additionalProperties: true },
    },
  },
};

function parseRequest<T>(schema: ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Request validation failed");
  }
  return parsed.data;
}

function bearerMatches(request: FastifyRequest, key: string): boolean {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(key);
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}

function requireMutationKey(
  request: FastifyRequest,
  reply: FastifyReply,
  mutationKey: string | undefined,
  environment: ServerOptions["environment"],
): boolean {
  if (!mutationKey) {
    if (environment === "production") {
      reply.code(503).send({
        error: {
          code: "MUTATION_API_UNAVAILABLE",
          message: "Mutation API is not configured",
          requestId: request.id,
        },
      });
      return false;
    }
    return true;
  }
  if (!bearerMatches(request, mutationKey)) {
    reply.code(401).send({
      error: {
        code: "UNAUTHORIZED",
        message: "Unauthorized",
        requestId: request.id,
      },
    });
    return false;
  }
  return true;
}

function rpcStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const candidate = error as {
    status?: unknown;
    response?: { status?: unknown };
  };
  if (typeof candidate.response?.status === "number")
    return candidate.response.status;
  return typeof candidate.status === "number" ? candidate.status : undefined;
}

async function retryRpc<T>(
  operation: () => Promise<T>,
  request: FastifyRequest,
  delayMs: number,
): Promise<T> {
  const maxAttempts = 3;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const status = rpcStatus(error);
      const retryable = status === undefined || status === 429 || status >= 500;
      if (!retryable || attempt >= maxAttempts) throw error;
      const delay = delayMs * 2 ** (attempt - 1);
      request.log.warn(
        { attempt, delayMs: delay, status },
        "Transient Horizon request failure",
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

/** Build the Fastify application without opening a network listener. */
export async function buildServer(
  options: ServerOptions = {},
): Promise<FastifyInstance<Server, IncomingMessage, ServerResponse>> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: ["req.headers.authorization", "req.headers.cookie"],
    },
    bodyLimit: 1_048_576,
    ajv: { customOptions: { removeAdditional: false } },
  });
  const horizon = new Horizon.Server(options.horizonUrl ?? config.HORIZON_URL);
  const mutationKey = options.mutationKey ?? config.API_MUTATION_KEY;
  const environment = options.environment ?? config.NODE_ENV;
  const allowedOrigins = options.corsOrigins ?? config.corsOrigins;

  await app.register(helmet);
  await app.register(cors, {
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  });
  await app.register(websocket);
  await app.register(rateLimit, {
    max: options.rateLimitMax ?? config.RATE_LIMIT_MAX,
    timeWindow: "1 minute",
  });
  await app.register(swagger, {
    openapi: {
      info: {
        title: "Blocksmith Forge Backend API",
        description: "Pool metrics and Stellar Horizon account API.",
        version: "1.0.0",
      },
      tags: [
        { name: "health" },
        { name: "pools" },
        { name: "volume" },
        { name: "accounts" },
      ],
      components: {
        securitySchemes: {
          MutationBearer: { type: "http", scheme: "bearer" },
        },
      },
    },
  });

  app.setErrorHandler((error, request, reply) => {
    let statusCode = 500;
    let code = "INTERNAL_ERROR";
    let message = "An unexpected error occurred";
    if (error instanceof ApiError) {
      ({ statusCode, code, message } = error);
    } else if (error instanceof PoolNotFoundError) {
      statusCode = 404;
      code = "POOL_NOT_FOUND";
      message = "Pool not found";
    } else if (
      error instanceof ZodError ||
      (typeof error === "object" && error !== null && "validation" in error)
    ) {
      statusCode = 400;
      code = "VALIDATION_ERROR";
      message = "Request validation failed";
    } else if (
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error
    ) {
      const candidateStatus = (error as { statusCode?: unknown }).statusCode;
      if (
        typeof candidateStatus === "number" &&
        candidateStatus >= 400 &&
        candidateStatus < 500
      ) {
        statusCode = candidateStatus;
        code = statusCode === 429 ? "RATE_LIMITED" : "INVALID_REQUEST";
        message = statusCode === 429 ? "Too many requests" : "Request failed";
      }
    }
    if (statusCode >= 500) {
      request.log.error(
        {
          requestId: request.id,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Request failed",
      );
    }
    reply.code(statusCode).send({
      error: { code, message, requestId: request.id },
    });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: request.id,
      },
    });
  });

  app.get(
    "/health",
    {
      schema: {
        tags: ["health"],
        summary: "Liveness check",
        response: {
          200: { type: "object", properties: { status: { type: "string" } } },
        },
      },
    },
    async () => ({ status: "ok" }),
  );
  app.get(
    "/ready",
    {
      schema: {
        tags: ["health"],
        summary: "Database readiness check",
        response: {
          200: { type: "object", properties: { status: { type: "string" } } },
          500: ERROR_SCHEMA,
        },
      },
    },
    async () => {
      await pingDatabase();
      return { status: "ready" };
    },
  );
  app.get(
    "/openapi.json",
    {
      schema: { hide: true },
    },
    async () => app.swagger(),
  );

  const registerApiRoutes = async (scope: FastifyInstance): Promise<void> => {
    scope.get(
      "/pools",
      {
        schema: {
          tags: ["pools"],
          summary: "List pools",
          querystring: {
            type: "object",
            properties: {
              limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
              offset: { type: "integer", minimum: 0, default: 0 },
            },
          },
          response: {
            200: {
              type: "object",
              properties: {
                pools: { type: "array", items: POOL_SCHEMA },
                count: { type: "integer" },
                totalCount: { type: "string" },
                limit: { type: "integer" },
                offset: { type: "integer" },
              },
            },
            400: ERROR_SCHEMA,
          },
        },
      },
      async (request) => {
        const { limit, offset } = parseRequest(paginationSchema, request.query);
        const page = await getAllPools(limit, offset);
        return {
          pools: page.pools,
          count: page.pools.length,
          totalCount: page.totalCount,
          limit,
          offset,
        };
      },
    );

    scope.get<{ Params: { poolId: string } }>(
      "/pools/:poolId",
      {
        schema: {
          tags: ["pools"],
          summary: "Get a pool",
          params: POOL_ID_PARAM_SCHEMA,
          response: { 200: POOL_SCHEMA, 400: ERROR_SCHEMA, 404: ERROR_SCHEMA },
        },
      },
      async (request) => {
        const { poolId } = parseRequest(poolParamsSchema, request.params);
        const pool = await getPool(poolId);
        if (!pool) throw new ApiError(404, "POOL_NOT_FOUND", "Pool not found");
        return pool;
      },
    );

    scope.get<{ Params: { poolId: string } }>(
      "/pools/:poolId/volume",
      {
        schema: {
          tags: ["volume"],
          summary: "Get pool volume metrics",
          params: POOL_ID_PARAM_SCHEMA,
          response: {
            200: VOLUME_SCHEMA,
            400: ERROR_SCHEMA,
            404: ERROR_SCHEMA,
          },
        },
      },
      async (request) => {
        const { poolId } = parseRequest(poolParamsSchema, request.params);
        const volume = await getVolumeMetrics(poolId);
        if (!volume)
          throw new ApiError(
            404,
            "VOLUME_NOT_FOUND",
            "Volume metrics not found",
          );
        return volume;
      },
    );

    scope.get(
      "/volume/24h",
      {
        schema: {
          tags: ["volume"],
          summary: "Get total 24-hour volume",
          response: {
            200: {
              type: "object",
              properties: {
                totalVolume24h: { type: "integer" },
                timestamp: { type: "string", format: "date-time" },
              },
            },
          },
        },
      },
      async () => ({
        totalVolume24h: await getTotalVolume24h(),
        timestamp: new Date().toISOString(),
      }),
    );

    scope.get<{ Params: { poolId: string } }>(
      "/pools/:poolId/reserves",
      {
        schema: {
          tags: ["pools"],
          summary: "Get pool reserves",
          params: POOL_ID_PARAM_SCHEMA,
          response: {
            200: RESERVES_SCHEMA,
            400: ERROR_SCHEMA,
            404: ERROR_SCHEMA,
          },
        },
      },
      async (request) => {
        const { poolId } = parseRequest(poolParamsSchema, request.params);
        const pool = await getPool(poolId);
        if (!pool) throw new ApiError(404, "POOL_NOT_FOUND", "Pool not found");
        return {
          reserveA: pool.reserve_a,
          reserveB: pool.reserve_b,
          lastUpdated: pool.updated_at,
        };
      },
    );

    scope.post<{ Params: { poolId: string }; Body: PoolUpdateBody }>(
      "/pools/:poolId/update",
      {
        schema: {
          tags: ["pools"],
          summary: "Update pool metrics",
          security: [{ MutationBearer: [] }],
          params: POOL_ID_PARAM_SCHEMA,
          body: {
            type: "object",
            additionalProperties: false,
            minProperties: 1,
            properties: {
              tokenA: { type: "string", minLength: 1, maxLength: 255 },
              tokenB: { type: "string", minLength: 1, maxLength: 255 },
              reserveA: { type: "integer", minimum: 0 },
              reserveB: { type: "integer", minimum: 0 },
              totalLiquidity: { type: "integer", minimum: 0 },
              lpTokenSupply: { type: "integer", minimum: 0 },
            },
          },
          response: {
            200: POOL_SCHEMA,
            400: ERROR_SCHEMA,
            401: ERROR_SCHEMA,
            404: ERROR_SCHEMA,
          },
        },
      },
      async (request, reply) => {
        if (!requireMutationKey(request, reply, mutationKey, environment))
          return;
        const { poolId } = parseRequest(poolParamsSchema, request.params);
        const updates = parseRequest(updateBodySchema, request.body);
        const updated = await updatePool(poolId, updates);
        broadcastUpdate(app, "pool_update", updated);
        return updated;
      },
    );

    scope.post<{ Body: SwapBody }>(
      "/swaps/record",
      {
        schema: {
          tags: ["volume"],
          summary: "Record swap volume",
          security: [{ MutationBearer: [] }],
          body: {
            type: "object",
            additionalProperties: false,
            required: ["poolId", "amountIn"],
            properties: {
              poolId: { type: "string", pattern: "^[A-Za-z0-9_-]{1,255}$" },
              amountIn: { type: "integer", minimum: 1 },
              amountOut: { type: "integer", minimum: 1 },
            },
          },
          response: {
            200: {
              type: "object",
              properties: { success: { type: "boolean" } },
            },
            400: ERROR_SCHEMA,
            401: ERROR_SCHEMA,
          },
        },
      },
      async (request, reply) => {
        if (!requireMutationKey(request, reply, mutationKey, environment))
          return;
        const body = parseRequest(swapBodySchema, request.body);
        await recordSwap(body.poolId, body.amountIn);
        broadcastUpdate(app, "swap_recorded", {
          poolId: body.poolId,
          amountIn: body.amountIn,
        });
        return { success: true };
      },
    );

    scope.get<{ Params: { accountId: string } }>(
      "/accounts/:accountId",
      {
        schema: {
          tags: ["accounts"],
          summary: "Get a Stellar account",
          params: {
            type: "object",
            required: ["accountId"],
            properties: {
              accountId: { type: "string", pattern: "^G[A-Z2-7]{55}$" },
            },
          },
          response: {
            200: ACCOUNT_SCHEMA,
            400: ERROR_SCHEMA,
            404: ERROR_SCHEMA,
          },
        },
      },
      async (request) => {
        const { accountId } = parseRequest(accountParamsSchema, request.params);
        try {
          const account = await retryRpc(
            () => horizon.accounts().accountId(accountId).call(),
            request,
            options.horizonRetryDelayMs ?? 100,
          );
          return {
            accountId: account.account_id,
            sequence: account.sequence,
            balances: account.balances,
          };
        } catch (error) {
          if (rpcStatus(error) === 404) {
            throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found");
          }
          throw error;
        }
      },
    );
  };

  app.register(registerApiRoutes, { prefix: "/api/v1" });
  app.register(registerApiRoutes, { prefix: "/api" });
  app.register(async (scope) => {
    scope.get("/ws", { websocket: true }, (socket) => {
      socket.send(
        JSON.stringify({ type: "connected", message: "WebSocket connected" }),
      );
    });
  });
  app.addHook("onClose", async () => closePool());
  return app;
}

/** Broadcast a JSON event to all currently connected WebSocket clients. */
export function broadcastUpdate(
  app: FastifyInstance<Server, IncomingMessage, ServerResponse>,
  type: string,
  data: unknown,
): void {
  const payload = JSON.stringify({ type, data });
  for (const client of app.websocketServer.clients) {
    if (client.readyState === 1) client.send(payload);
  }
}
