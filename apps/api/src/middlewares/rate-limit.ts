import { MemoryStore, rateLimit } from "express-rate-limit";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ErrorCode } from "@chonna/shared";
import { env } from "../config/env.js";
import { clientIpKey } from "../utils/client-ip.js";
import { PENDING_TWO_FACTOR_COOKIE_NAME } from "../utils/cookies.js";
import { verifyPendingEnrollmentToken, verifyPendingTwoFactorToken } from "../utils/jwt.js";

interface RateLimiterConfig {
  windowMs: number;
  max: number;
  message: string;
  /** Defaults to the client IP. */
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
  /** Only error responses (>= 400) count: logging in correctly does not spend the quota, so a shared
   * network (mobile NAT, office) is not locked out by the people who do get their password right. */
  skipSuccessfulRequests?: boolean;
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
    message: { status: "fail", message: config.message, code: ErrorCode.RATE_LIMITED },
    // Never the library default: it does not know the visitor IP lent by the web server.
    keyGenerator: config.keyGenerator ?? ipKey,
    ...(config.skip ? { skip: config.skip } : {}),
    ...(config.skipSuccessfulRequests ? { skipSuccessfulRequests: true } : {}),
  });
}

/** Visitor IP (IPv6 grouped by /56); trusts `x-client-ip` only with a valid internal token. */
function ipKey(req: Request): string {
  return clientIpKey(req, env.internalApiToken);
}

/** Global backstop. Health checks are exempt so the platform probe never competes with real clients. */
const globalRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: "Demasiadas solicitudes, intenta de nuevo más tarde.",
  skip: (req) => req.originalUrl.startsWith("/api/v1/health"),
});

/** Email from the body, trimmed and lowercased; null when there is no usable one. */
function normalizedBodyEmail(req: Request): string | null {
  const raw = (req.body as { email?: unknown } | undefined)?.email;
  // Normalize BEFORE measuring: validation trims before its max(254), so a padded email reaches the
  // handler clean; measuring the raw value here would fall back to IP and bypass the per-account limit.
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return email.length > 0 && email.length <= 254 ? email : null;
}

function emailKeyGenerator(req: Request): string {
  const email = normalizedBodyEmail(req);
  return email ? `email:${email}` : ipKey(req);
}

/** Per email + IP: a stranger typing someone's email fills THEIR bucket, not the owner's. */
function emailAndIpKeyGenerator(req: Request): string {
  const email = normalizedBodyEmail(req);
  return email ? `email:${email}|${ipKey(req)}` : ipKey(req);
}

/**
 * Login, per IP: counts failures only. 10 and not 5 because an IP can be a shared mobile or office
 * network; the fine brake against guessing ONE password is the per-account limiter.
 */
const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Demasiados intentos de inicio de sesión, intenta de nuevo en unos minutos.",
  skipSuccessfulRequests: true,
});

/** Login, per email from the SAME IP: 5 failures / 15 min. */
const loginAccountRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Demasiados intentos con esta cuenta, intenta de nuevo en 15 minutos.",
  keyGenerator: emailAndIpKeyGenerator,
  skipSuccessfulRequests: true,
});

/** Login, ceiling per email from ANY IP: 30 failures. The brake on distributed attacks. */
const loginEmailCeilingRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Demasiados intentos con esta cuenta, intenta de nuevo en 15 minutos.",
  keyGenerator: emailKeyGenerator,
  skipSuccessfulRequests: true,
});

/** Account (`sub`) of the pending-login cookie, whichever kind it is; null if absent or invalid. */
function pendingTokenSubject(req: Request): string | null {
  const token = req.cookies?.[PENDING_TWO_FACTOR_COOKIE_NAME] as string | undefined;
  if (!token) return null;
  try {
    return verifyPendingTwoFactorToken(token).sub;
  } catch {
    try {
      return verifyPendingEnrollmentToken(token).sub;
    } catch {
      return null;
    }
  }
}

/**
 * Second step (`/2fa/verify`, `/2fa/enroll/*`): 10 / 15 min per account, taken from the pending
 * token (two admins behind one NAT must not share a quota; there is no `req.user` yet). Without a
 * valid token it falls back to the IP. The strict per-account code lockout lives in the 2FA service;
 * this limiter only caps request volume.
 */
const twoFactorRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Demasiados intentos, intenta de nuevo en unos minutos.",
  keyGenerator: (req) => {
    const subject = pendingTokenSubject(req);
    return subject ? `pending:${subject}` : ipKey(req);
  },
});

/**
 * Public contact form: 10 submissions / 15 min per IP (BACKEND_SECURITY §7, public resource with
 * side effects). Counts every request, honeypot and invalid ones included.
 */
const leadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Ya recibimos varios mensajes desde tu conexión; intenta de nuevo en unos minutos.",
});

export {
  createRateLimiter,
  leadRateLimiter,
  globalRateLimiter,
  loginRateLimiter,
  loginAccountRateLimiter,
  loginEmailCeilingRateLimiter,
  twoFactorRateLimiter,
};
