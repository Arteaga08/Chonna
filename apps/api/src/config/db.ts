import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

const MAX_RETRIES = 5;
const RETRY_BASE_DELAY_MS = 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Connects with exponential backoff: a transient DB failure at boot must not kill the process silently. */
async function connectDatabase(): Promise<void> {
  mongoose.set("strictQuery", true);
  // Indexes are synced as a deploy step in production, not on every boot.
  mongoose.set("autoIndex", !env.isProduction);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      await mongoose.connect(env.mongodbUri);
      logger.info({ attempt }, "Conexión a MongoDB establecida");
      return;
    } catch (error) {
      logger.error({ attempt, err: error }, "Fallo al conectar a MongoDB");
      if (attempt === MAX_RETRIES) throw error;
      await sleep(RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
    }
  }
}

async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  logger.info("Conexión a MongoDB cerrada");
}

export { connectDatabase, disconnectDatabase };
