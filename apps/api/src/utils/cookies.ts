import type { Response } from "express";
import { env } from "../config/env.js";
import { parseDurationToMs, PENDING_TWO_FACTOR_TTL_MS } from "./jwt.js";

/**
 * The only place session cookies are built, so the security flags (BACKEND_SECURITY §1) are never
 * repeated or forgotten in a new endpoint. The refresh and pending cookies are scoped to
 * `/api/v1/auth` so they do not travel on every request; the access token needs `/`.
 *
 * `secure` comes from the explicit `COOKIE_SECURE` switch (BACKEND_SECURITY §9). The same `domain`
 * must be used when clearing a cookie or the browser ignores the clear.
 */

const ACCESS_COOKIE_NAME = "access_token";
const REFRESH_COOKIE_NAME = "refresh_token";
const PENDING_TWO_FACTOR_COOKIE_NAME = "pending_2fa_token";

const AUTH_PATH = "/api/v1/auth";
const ACCESS_COOKIE_MAX_AGE_FALLBACK_MS = 15 * 60 * 1000;

function baseCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: "strict" as const,
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  };
}

/** Derived from the same value that signs the JWT: never two sources of truth for its lifetime. */
function accessCookieMaxAgeMs(): number {
  return parseDurationToMs(env.accessTokenTtl, ACCESS_COOKIE_MAX_AGE_FALLBACK_MS);
}

function refreshCookieMaxAgeMs(): number {
  return env.refreshTokenTtlDays * 24 * 60 * 60 * 1000;
}

function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
): void {
  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    ...baseCookieOptions(),
    path: "/",
    maxAge: accessCookieMaxAgeMs(),
  });
  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...baseCookieOptions(),
    path: AUTH_PATH,
    maxAge: refreshCookieMaxAgeMs(),
  });
}

function setPendingTwoFactorCookie(res: Response, token: string): void {
  res.cookie(PENDING_TWO_FACTOR_COOKIE_NAME, token, {
    ...baseCookieOptions(),
    path: AUTH_PATH,
    maxAge: PENDING_TWO_FACTOR_TTL_MS,
  });
}

function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE_NAME, { ...baseCookieOptions(), path: "/" });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...baseCookieOptions(), path: AUTH_PATH });
  res.clearCookie(PENDING_TWO_FACTOR_COOKIE_NAME, { ...baseCookieOptions(), path: AUTH_PATH });
}

/** Redeeming the pending token must not end the session, so it clears only that cookie. */
function clearPendingTwoFactorCookie(res: Response): void {
  res.clearCookie(PENDING_TWO_FACTOR_COOKIE_NAME, { ...baseCookieOptions(), path: AUTH_PATH });
}

export {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  PENDING_TWO_FACTOR_COOKIE_NAME,
  setAuthCookies,
  setPendingTwoFactorCookie,
  clearAuthCookies,
  clearPendingTwoFactorCookie,
};
