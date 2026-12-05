import "dotenv/config";
import { z } from "zod";

const originSchema = z
  .string()
  .url()
  .refine(
    (value) => new URL(value).origin === value,
    "Must be an origin without a path",
  );

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    HOST: z.string().min(1).default("0.0.0.0"),
    DB_HOST: z.string().min(1).default("localhost"),
    DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    DB_NAME: z.string().min(1).default("blocksmith_forge"),
    DB_USER: z.string().min(1).default("postgres"),
    DB_PASSWORD: z.string().optional(),
    DB_SSL: z.enum(["true", "false"]).default("false"),
    HORIZON_URL: z
      .string()
      .url()
      .default("https://horizon-testnet.stellar.org"),
    CORS_ORIGIN: z.string().optional(),
    API_MUTATION_KEY: z.string().min(32).optional(),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10000).default(100),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV !== "production") return;
    for (const key of [
      "DB_HOST",
      "DB_NAME",
      "DB_USER",
      "DB_PASSWORD",
      "API_MUTATION_KEY",
      "CORS_ORIGIN",
    ] as const) {
      if (!process.env[key]) {
        context.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must be explicitly configured in production`,
        });
      }
    }
  });

const envResult = envSchema.safeParse(process.env);
const parsedEnv = envResult.success ? envResult.data : envSchema.parse({});
const corsOrigins = parsedEnv.CORS_ORIGIN
  ? parsedEnv.CORS_ORIGIN.split(",").map((origin) => origin.trim())
  : parsedEnv.NODE_ENV === "production"
    ? []
    : ["http://localhost:3000"];

/** Validated runtime configuration. Secrets are never included in loggable output. */
export const config = {
  ...parsedEnv,
  corsOrigins,
  dbSsl: parsedEnv.DB_SSL === "true",
};

/** Fail startup with field names only; never include secret values in errors. */
export function assertValidConfig(): void {
  if (!envResult.success) {
    const fields = [
      ...new Set(envResult.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new Error(
      `Invalid runtime environment configuration: ${fields.join(", ")}`,
    );
  }
  if (corsOrigins.some((origin) => !originSchema.safeParse(origin).success)) {
    throw new Error(
      "CORS_ORIGIN must contain comma-separated origins without paths",
    );
  }
  if (
    config.NODE_ENV === "production" &&
    new URL(config.HORIZON_URL).protocol !== "https:"
  ) {
    throw new Error("HORIZON_URL must use HTTPS in production");
  }
}
