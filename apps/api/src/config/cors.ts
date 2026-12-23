import type { CorsOptions } from "cors";
import { env } from "./env.js";

/** Single origin whitelist shared by CORS and `verifyOrigin`. localhost only outside production. */
const allowedOrigins: readonly string[] = env.isProduction
  ? [env.clientUrl]
  : [env.clientUrl, "http://localhost:3000"];

const corsOptions: CorsOptions = {
  origin: [...allowedOrigins],
  credentials: true,
};

export { allowedOrigins, corsOptions };
