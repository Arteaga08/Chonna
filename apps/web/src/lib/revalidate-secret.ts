import { createHash, timingSafeEqual } from "node:crypto";

const MIN_SECRET_LENGTH = 48;

/** Shared secret, read only on the server (never NEXT_PUBLIC_). Undefined when missing or too short. */
function configuredSecret(): string | undefined {
  const secret = process.env.REVALIDATE_SECRET;
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : undefined;
}

/** Constant-time comparison: both sides are hashed first so lengths never leak. */
function isValidSecret(received: string | null, expected: string): boolean {
  if (!received) return false;
  const a = createHash("sha256").update(received).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export { configuredSecret, isValidSecret };
