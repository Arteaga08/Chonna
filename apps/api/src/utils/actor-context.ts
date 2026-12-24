import type { Request } from "express";
import { env } from "../config/env.js";
import { AppError } from "./app-error.js";
import { resolveClientIp } from "./client-ip.js";
import { ErrorCode } from "@chonna/shared";

/** Who performs an admin action, as the services need it for audit entries. */
interface ActorContext {
  actorId: string;
  ip: string;
  userAgent: string | undefined;
}

/** Builds the actor from `req.user` (set by `protect`); a missing user is a wiring bug → 401. */
function actorContext(req: Request): ActorContext {
  if (!req.user) {
    throw new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
  }
  return {
    actorId: req.user.id,
    ip: resolveClientIp(req, env.internalApiToken),
    userAgent: req.headers["user-agent"],
  };
}

export { actorContext };
export type { ActorContext };
