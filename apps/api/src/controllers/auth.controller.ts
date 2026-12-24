import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ErrorCode, type AuthSessionResponse, type LoginResponse } from "@chonna/shared";
import { env } from "../config/env.js";
import * as authService from "../services/auth.service.js";
import type { SessionMeta } from "../services/session.service.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { resolveClientIp } from "../utils/client-ip.js";
import {
  PENDING_TWO_FACTOR_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  clearPendingTwoFactorCookie,
  setAuthCookies,
  setPendingTwoFactorCookie,
} from "../utils/cookies.js";
import { verifyPendingEnrollmentToken, verifyPendingTwoFactorToken } from "../utils/jwt.js";
import { sendResponse } from "../utils/send-response.js";

/** Thin controllers: parse the request, call the service, shape the response. No business logic. */

function sessionMeta(req: Request): SessionMeta {
  return {
    userAgent: req.headers["user-agent"],
    ip: resolveClientIp(req, env.internalApiToken),
  };
}

/**
 * Reads and verifies the pending-login cookie with the verifier for the expected purpose. Missing,
 * expired, forged or wrong-purpose tokens all become the same 401, so the client just restarts login.
 */
function readPendingToken<TPayload>(req: Request, verify: (token: string) => TPayload): TPayload {
  const token = req.cookies?.[PENDING_TWO_FACTOR_COOKIE_NAME] as string | undefined;
  const missing = () =>
    new AppError(
      "Tu inicio de sesión ya no es válido, vuelve a empezar",
      401,
      undefined,
      ErrorCode.PENDING_LOGIN_MISSING,
    );
  if (!token) throw missing();
  try {
    return verify(token);
  } catch (error) {
    if (error instanceof AppError || error instanceof jwt.JsonWebTokenError) throw missing();
    throw error;
  }
}

const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body, sessionMeta(req));
  setPendingTwoFactorCookie(res, result.pendingToken);

  const requiresCode = result.outcome === "twoFactorRequired";
  const data: LoginResponse = { next: requiresCode ? "twoFactor" : "twoFactorSetup" };
  sendResponse(
    res,
    200,
    requiresCode
      ? "Ingresa el código de tu app de autenticación."
      : "Activa la verificación en dos pasos para continuar.",
    data,
  );
});

const verifyTwoFactor = asyncHandler(async (req: Request, res: Response) => {
  const { sub, sessionVersion } = readPendingToken(req, verifyPendingTwoFactorToken);
  const { session, user } = await authService.completeTwoFactorLogin(
    sub,
    sessionVersion,
    req.body.code,
    sessionMeta(req),
  );

  clearPendingTwoFactorCookie(res);
  setAuthCookies(res, session);
  const data: AuthSessionResponse = { user };
  sendResponse(res, 200, "Sesión iniciada.", data);
});

/**
 * Forced enrollment: `login` gave no session, only the enrollment pending token. These two handlers
 * read that cookie without `protect`; its distinct purpose is what stops the pending token of an
 * account that already has 2FA from reaching here and replacing the secret.
 */
const beginTwoFactorEnrollment = asyncHandler(async (req: Request, res: Response) => {
  const { sub, sessionVersion } = readPendingToken(req, verifyPendingEnrollmentToken);
  const enrollment = await authService.beginTwoFactorEnrollment(sub, sessionVersion);
  sendResponse(res, 200, "Escanea el código QR con tu app de autenticación.", enrollment);
});

const completeTwoFactorEnrollment = asyncHandler(async (req: Request, res: Response) => {
  const { sub, sessionVersion } = readPendingToken(req, verifyPendingEnrollmentToken);
  const { session, user } = await authService.completeTwoFactorEnrollment(
    sub,
    sessionVersion,
    req.body.code,
    sessionMeta(req),
  );

  clearPendingTwoFactorCookie(res);
  setAuthCookies(res, session);
  const data: AuthSessionResponse = { user };
  sendResponse(res, 200, "Verificación en dos pasos activada. Sesión iniciada.", data);
});

const refresh = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!rawRefreshToken) {
    throw new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
  }
  const session = await authService.refreshSession(rawRefreshToken, sessionMeta(req));
  setAuthCookies(res, session);
  sendResponse(res, 200, "Sesión renovada.", null);
});

const logout = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.logout(rawRefreshToken, sessionMeta(req));
  clearAuthCookies(res);
  sendResponse(res, 200, "Sesión cerrada.", null);
});

const logoutAll = asyncHandler(async (req: Request, res: Response) => {
  await authService.logoutAll(req.user!.id, sessionMeta(req));
  clearAuthCookies(res);
  sendResponse(res, 200, "Se cerraron todas tus sesiones.", null);
});

const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.id);
  const data: AuthSessionResponse = { user };
  sendResponse(res, 200, "OK", data);
});

export {
  login,
  verifyTwoFactor,
  beginTwoFactorEnrollment,
  completeTwoFactorEnrollment,
  refresh,
  logout,
  logoutAll,
  me,
};
