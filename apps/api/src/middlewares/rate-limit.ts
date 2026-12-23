import rateLimit, { MemoryStore } from "express-rate-limit";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { env } from "../config/env.js";

interface RateLimiterConfig {
  windowMs: number;
  max: number;
  message: string;
  skip?: (req: Request) => boolean;
}

/**
 * Per-action rate limiter factory. A no-op when RATE_LIMIT_ENABLED is false (dev/test default).
 * Explicit MemoryStore per limiter; moving to Redis is the trigger when scaling past one instance.
 * Admin routes never use this: their barrier is auth + role.
 */
function createRateLimiter(config: RateLimiterConfig): RequestHandler {
  if (!env.rateLimitEnabled) {
    return (_req: Request, _res: Response, next: NextFunction): void => next();
  }
  return rateLimit({
    windowMs: config.windowMs,
    limit: config.max,
    standardHeaders: true,
    legacyHeaders: false,
    store: new MemoryStore(),
    message: { status: "fail", message: config.message },
    ...(config.skip ? { skip: config.skip } : {}),
  });
}

/** Global backstop. Health checks are exempt so the platform probe never competes with real clients. */
const globalRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: "Demasiadas solicitudes, intenta de nuevo más tarde.",
  skip: (req) => req.originalUrl.startsWith("/api/v1/health"),
});

export { createRateLimiter, globalRateLimiter };
