import { assertValidConfig, config } from "./config";
import { closePool, initializeDatabase } from "./db";
import { buildServer } from "./index";

/** Validate configuration, initialize PostgreSQL, and start the HTTP server. */
export async function start(): Promise<void> {
  const app = await buildServer();
  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    app.log.info({ signal }, "Graceful shutdown started");
    try {
      await app.close();
    } catch (error) {
      app.log.error(
        {
          signal,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "HTTP server shutdown failed",
      );
      process.exitCode = 1;
    }
    try {
      await closePool();
    } catch (error) {
      app.log.error(
        {
          signal,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Database pool shutdown failed",
      );
      process.exitCode = 1;
    }
  };

  try {
    assertValidConfig();
    await initializeDatabase();
    await app.listen({ port: config.PORT, host: config.HOST });
    app.log.info(
      { port: config.PORT, host: config.HOST },
      "API server listening",
    );
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
    process.once("SIGINT", () => void shutdown("SIGINT"));
  } catch (error) {
    app.log.error(
      { errorName: error instanceof Error ? error.name : "UnknownError" },
      "Application startup failed",
    );
    try {
      await app.close();
    } catch (closeError) {
      app.log.error(
        {
          errorName:
            closeError instanceof Error ? closeError.name : "UnknownError",
        },
        "Application cleanup failed",
      );
    }
    try {
      await closePool();
    } catch (closeError) {
      app.log.error(
        {
          errorName:
            closeError instanceof Error ? closeError.name : "UnknownError",
        },
        "Database cleanup failed",
      );
    }
    process.exitCode = 1;
  }
}

if (require.main === module) {
  void start();
}
