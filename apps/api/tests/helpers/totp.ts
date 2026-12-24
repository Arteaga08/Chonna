import { generateSync } from "otplib";

const STEP_SECONDS = 30;

/**
 * TOTP code for a step neighbouring the current one (`offset` -1, 0 or +1: the window the service
 * accepts). The service refuses to reuse an accepted step (anti-replay), so a test needing two
 * valid codes in a row for the same account uses 0 and then 1, without waiting 30 real seconds.
 */
function totpAtOffset(secret: string, offset: -1 | 0 | 1 = 0): string {
  return generateSync({ secret, epoch: Math.floor(Date.now() / 1000) + offset * STEP_SECONDS });
}

/** A 6-digit code that is certainly not valid for this secret now or in the adjacent steps. */
function wrongCode(secret: string): string {
  const valid = new Set([-1, 0, 1].map((o) => totpAtOffset(secret, o as -1 | 0 | 1)));
  for (let n = 0; n < 1000; n += 1) {
    const candidate = String(n * 997 + 123)
      .padStart(6, "0")
      .slice(-6);
    if (!valid.has(candidate)) return candidate;
  }
  throw new Error("no wrong code found");
}

export { totpAtOffset, wrongCode };
