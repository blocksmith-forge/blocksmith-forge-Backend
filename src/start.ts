import "dotenv/config";
import { z } from "zod";
import { closePool, initializeDatabase } from "./db";
import { buildServer } from "./index";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("0.0.0.0"),
  DB_HOST: z.string().min(1).optional(),
  DB_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  DB_NAME: z.string().min(1).optional(),
  DB_USER: z.string().min(1).optional(),
  DB_PASSWORD: z.string().min(1).optional(),
  DB_SSL: z.enum(["true", "false"]).default("false"),
  HORIZON_URL: z.url().default("https://horizon-testnet.stellar.org"),
  CORS_ORIGIN: z.string().optional(),
  API_MUTATION_KEY: z.string().min(32).optional(),
});

const env = envSchema.parse(process.env);

async function start(): Promise<void> {
  if (env.NODE_ENV === "production" && !env.API_MUTATION_KEY) {
    throw new Error("API_MUTATION_KEY is required in production");
  }
  await initializeDatabase();
  const app = buildServer({
    horizonUrl: env.HORIZON_URL,
    mutationKey: env.API_MUTATION_KEY,
  });
  await app.listen({ port: env.PORT, host: env.HOST });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "Shutting down");
    await app.close();
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

start().catch((error: unknown) => {
  console.error(error);
  void closePool();
  process.exitCode = 1;
});
