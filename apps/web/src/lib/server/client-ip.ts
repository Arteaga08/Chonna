import { isIP } from "node:net";

/**
 * Real visitor IP behind trusted proxies (BACKEND_SECURITY §12). `x-forwarded-for` is a list where
 * each proxy appends the address it saw, so only the entry `hops` positions from the right was
 * written by infrastructure we trust; anything to its left is client-controlled and ignored.
 * `hops = 0` means "no proxy in front", so the header is not trusted at all.
 */
const UNKNOWN_IP = "unknown";

function resolveVisitorIp(headers: Headers, hops: number): string {
  if (hops < 1) return UNKNOWN_IP;
  const header = headers.get("x-forwarded-for");
  if (!header) return UNKNOWN_IP;

  const entries = header.split(",").map((entry) => entry.trim());
  const candidate = entries[entries.length - hops];
  return candidate && isIP(candidate) !== 0 ? candidate : UNKNOWN_IP;
}

export { resolveVisitorIp, UNKNOWN_IP };
