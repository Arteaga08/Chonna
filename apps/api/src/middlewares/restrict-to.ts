import type { NextFunction, Request, Response } from "express";
import { ErrorCode, type UserRole } from "@chonna/shared";
import { AppError } from "../utils/app-error.js";

/** Checks `req.user.role`. Always runs after `protect`: `router.use(protect, restrictTo("admin"))`. */
function restrictTo(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      next(new AppError("No tienes permiso para hacer esto", 403, undefined, ErrorCode.FORBIDDEN));
      return;
    }
    next();
  };
}

export { restrictTo };
