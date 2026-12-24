import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { allowedOrigins, corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { httpLogger } from "./config/http-logger.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { mongoSanitize } from "./middlewares/mongo-sanitize.js";
import { notFound } from "./middlewares/not-found.js";
import { globalRateLimiter } from "./middlewares/rate-limit.js";
import { sanitizeInput } from "./middlewares/sanitize-input.js";
import { verifyOrigin } from "./middlewares/verify-origin.js";
import { v1Router } from "./routes/index.js";

/**
 * Builds the app without opening a port or connecting to the DB (testable with supertest).
 * Middleware order (BACKEND_SECURITY §13): helmet -> request log -> cors -> json(10kb) ->
 * cookieParser -> mongoSanitize -> sanitizeInput -> verifyOrigin -> rateLimit -> routers ->
 * notFound -> errorHandler.
 */
function buildApp(): Express {
  const app = express();

  // Without this, req.ip is the proxy's, collapsing per-IP limiters into one bucket.
  app.set("trust proxy", env.trustProxyHops);
  app.disable("x-powered-by");

  app.use(helmet());
  app.use(httpLogger);
  app.use(cors(corsOptions));
  // Admin bodies (case studies with long texts) get 64 kb; the global parser skips an already
  // parsed body, so every other route keeps the 10 kb cap.
  app.use("/api/v1/admin", express.json({ limit: "64kb" }));
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());
  app.use(mongoSanitize);
  app.use(sanitizeInput);
  app.use(verifyOrigin(allowedOrigins));
  app.use(globalRateLimiter);

  app.use("/api/v1", v1Router);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export { buildApp };
