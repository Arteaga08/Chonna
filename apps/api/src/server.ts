import type { Server } from "node:http";
import { buildApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { warnMissingIntegrations } from "./config/integrations.js";
import { logger } from "./config/logger.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start(): Promise<void> {
  warnMissingIntegrations();
  await connectDatabase();

  const app = buildApp();
  const server: Server = app.listen(env.port, () => {
    logger.info({ port: env.port, nodeEnv: env.nodeEnv }, "API de Chonna escuchando");
  });

  // The platform may resend SIGTERM; guard against a concurrent second shutdown.
  let shuttingDown = false;

  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info({ signal }, "Apagando servidor de forma ordenada");
    server.closeIdleConnections();
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
    // Safety net: force exit if the graceful close hangs.
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  process.on("unhandledRejection", (reason) => {
    logger.error({ err: reason }, "Unhandled promise rejection");
    process.exit(1);
  });
  process.on("uncaughtException", (error) => {
    logger.error({ err: error }, "Uncaught exception");
    process.exit(1);
  });
}

start().catch((error: unknown) => {
  logger.error({ err: error }, "Fallo fatal al arrancar el servidor");
  process.exit(1);
});
