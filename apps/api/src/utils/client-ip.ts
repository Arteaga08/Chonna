import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Request } from "express";
import { ipKeyGenerator } from "express-rate-limit";

/**
 * Client identity for rate limiters and the audit trail.
 *
 * The Next server (apps/web) calls the API as a single client. With `INTERNAL_API_TOKEN` it proves
 * who it is and may lend the real visitor IP in `x-client-ip`. Without the token that header is just
 * data anyone can forge, so it is ignored (BACKEND_SECURITY §12).
 *
 * Functions receive the configured token (instead of reading `env`) so `undefined` always means
 * "no token configured: trust nobody".
 */

/** An IPv6 /56 is what an ISP hands to one household. */
const IPV6_KEY_PREFIX = 56;

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function headerValue(req: Request, name: string): string | undefined {
  const value = req.headers[name];
  return typeof value === "string" ? value : undefined;
}

/** Constant-time comparison over digests, so length does not leak either. */
function hasValidInternalToken(req: Request, configuredToken: string | undefined): boolean {
  if (!configuredToken) return false;
  const received = headerValue(req, "x-internal-token");
  if (!received) return false;
  return timingSafeEqual(digest(received), digest(configuredToken));
}

function resolveClientIp(req: Request, configuredToken: string | undefined): string {
  if (hasValidInternalToken(req, configuredToken)) {
    const forwarded = headerValue(req, "x-client-ip");
    if (forwarded && isIP(forwarded) !== 0) return forwarded;
  }
  return req.ip ?? "unknown";
}

/** Rate-limit key per IP: IPv4 as is, IPv6 grouped by /56. */
function clientIpKey(req: Request, configuredToken: string | undefined): string {
  return ipKeyGenerator(resolveClientIp(req, configuredToken), IPV6_KEY_PREFIX);
}

/** Web-server request with no visitor behind it (cache revalidation): must not spend anyone's quota. */
function isTrustedServerRequest(req: Request, configuredToken: string | undefined): boolean {
  return (
    hasValidInternalToken(req, configuredToken) && headerValue(req, "x-client-ip") === undefined
  );
}

export { hasValidInternalToken, resolveClientIp, clientIpKey, isTrustedServerRequest };
