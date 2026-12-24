import type { NextFunction, Request, Response } from "express";
import { ErrorCode } from "@chonna/shared";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ACCESS_COOKIE_NAME } from "../utils/cookies.js";
import { verifyAccessToken } from "../utils/jwt.js";

/**
 * Verifies the access token in the HttpOnly cookie and loads `req.user` (BACKEND_SECURITY §3).
 *
 * Rejects when the token's `sessionVersion` differs from the user's current one (mass revocation:
 * logout-all, 2FA reset, seed overwrite), which is what kills an access token that, being a JWT, is
 * not revocable by itself. Also rejects an admin whose 2FA is not enabled: defense in depth for the
 * forced enrollment, at no extra query since the user is already loaded.
 */
const protect = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const token = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
  if (!token) {
    throw new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
  }

  const payload = verifyAccessToken(token);
  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
  }

  if (user.sessionVersion !== payload.sessionVersion || !user.twoFactor.enabled) {
    throw new AppError(
      "Tu sesión expiró, inicia sesión de nuevo",
      401,
      undefined,
      ErrorCode.SESSION_EXPIRED,
    );
  }

  req.user = { id: user._id.toString(), role: user.role };
  next();
});

export { protect };
