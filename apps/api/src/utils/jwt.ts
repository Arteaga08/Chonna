import jwt from "jsonwebtoken";
import type { UserRole } from "@chonna/shared";
import { env } from "../config/env.js";
import { AppError } from "./app-error.js";
import { ErrorCode } from "@chonna/shared";

/**
 * JWT signing and verification. The access token is short-lived and not revocable by itself
 * (revocation lives in `sessionVersion` + the Session collection). `purpose` keeps the three token
 * kinds apart; each `verify*` rejects a token with another purpose.
 *
 * `pending_2fa` (password OK, account already has 2FA: needs the code) and `pending_2fa_setup`
 * (password OK, account has no 2FA yet: must enroll) are DIFFERENT purposes on purpose: if they
 * shared one, the pending token of an account with active 2FA could call the enrollment endpoint and
 * replace its secret, downgrading 2FA to password-only. Both carry `sessionVersion` and are checked
 * against the user when redeemed (auth.service).
 */

// Algorithm pinned on sign AND verify: never accept the one the token declares.
const JWT_ALGORITHM = "HS256" as const;

const PENDING_TWO_FACTOR_TTL_MS = 5 * 60 * 1000;
const PENDING_TWO_FACTOR_TTL = "5m";

/** "15m" | "30s" | "1h" | "7d" to ms, so cookie maxAge derives from the same value that signs the JWT. */
function parseDurationToMs(value: string, fallbackMs: number): number {
  const match = /^(\d+)(s|m|h|d)$/.exec(value);
  if (!match) return fallbackMs;
  const unit = match[2] as "s" | "m" | "h" | "d";
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit];
  return Number(match[1]) * unitMs;
}

interface AccessTokenClaims {
  sub: string;
  role: UserRole;
  sessionVersion: number;
}

interface AccessTokenPayload extends Omit<jwt.JwtPayload, "sub">, AccessTokenClaims {
  purpose: "access";
}

interface PendingClaims {
  sub: string;
  sessionVersion: number;
}

interface PendingTwoFactorPayload extends Omit<jwt.JwtPayload, "sub">, PendingClaims {
  purpose: "pending_2fa";
}

interface PendingEnrollmentPayload extends Omit<jwt.JwtPayload, "sub">, PendingClaims {
  purpose: "pending_2fa_setup";
}

function decode(token: string): jwt.JwtPayload {
  return jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] }) as jwt.JwtPayload;
}

function signAccessToken(claims: AccessTokenClaims): string {
  const payload: AccessTokenPayload = { ...claims, purpose: "access" };
  return jwt.sign(payload, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.accessTokenTtl as jwt.SignOptions["expiresIn"],
  });
}

function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = decode(token);
  if (decoded.purpose !== "access") {
    throw new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
  }
  return decoded as AccessTokenPayload;
}

function signPendingTwoFactorToken(claims: PendingClaims): string {
  const payload: PendingTwoFactorPayload = { ...claims, purpose: "pending_2fa" };
  return jwt.sign(payload, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: PENDING_TWO_FACTOR_TTL,
  });
}

function verifyPendingTwoFactorToken(token: string): PendingTwoFactorPayload {
  const decoded = decode(token);
  if (decoded.purpose !== "pending_2fa") {
    throw new AppError(
      "No hay un inicio de sesión pendiente de verificación",
      401,
      undefined,
      ErrorCode.PENDING_LOGIN_MISSING,
    );
  }
  return decoded as PendingTwoFactorPayload;
}

function signPendingEnrollmentToken(claims: PendingClaims): string {
  const payload: PendingEnrollmentPayload = { ...claims, purpose: "pending_2fa_setup" };
  return jwt.sign(payload, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: PENDING_TWO_FACTOR_TTL,
  });
}

function verifyPendingEnrollmentToken(token: string): PendingEnrollmentPayload {
  const decoded = decode(token);
  if (decoded.purpose !== "pending_2fa_setup") {
    throw new AppError(
      "No hay un inicio de sesión pendiente de verificación",
      401,
      undefined,
      ErrorCode.PENDING_LOGIN_MISSING,
    );
  }
  return decoded as PendingEnrollmentPayload;
}

export {
  signAccessToken,
  verifyAccessToken,
  signPendingTwoFactorToken,
  verifyPendingTwoFactorToken,
  signPendingEnrollmentToken,
  verifyPendingEnrollmentToken,
  parseDurationToMs,
  PENDING_TWO_FACTOR_TTL_MS,
};
export type { AccessTokenPayload, PendingTwoFactorPayload, PendingEnrollmentPayload };
