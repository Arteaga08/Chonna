import type { Types } from "mongoose";
import type { AuthAction } from "@chonna/shared";
import { logger } from "../config/logger.js";
import { AuditLog, USER_AGENT_MAX_LENGTH, type AuditActorType } from "../models/audit-log.model.js";
import { hmacIp } from "../utils/crypto.js";

/**
 * Best-effort audit writer: a failed write is logged and swallowed, never thrown, so it can never
 * take down the request it describes (BACKEND_SECURITY §10). The IP is stored only as an HMAC and
 * the user agent trimmed. Never pass emails, tokens, codes or passwords in `metadata`.
 */

interface RecordAuditInput {
  action: AuthAction;
  /** Defaults to "user". A login attempt for an unknown email is a "user" event with no actorId. */
  actorType?: AuditActorType;
  actorId?: Types.ObjectId | string;
  targetId?: Types.ObjectId | string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, string | number | boolean>;
}

async function recordAudit(input: RecordAuditInput): Promise<void> {
  try {
    await AuditLog.create({
      action: input.action,
      module: "auth",
      actorType: input.actorType ?? "user",
      actorId: input.actorId,
      targetId: input.targetId,
      ipHash: input.ip ? hmacIp(input.ip) : undefined,
      userAgent: input.userAgent?.slice(0, USER_AGENT_MAX_LENGTH),
      metadata: input.metadata,
    });
  } catch (error) {
    // Only the action and the error are logged: the input may relate to a person.
    logger.error({ err: error, action: input.action }, "Fallo al registrar el audit log");
  }
}

export { recordAudit };
export type { RecordAuditInput };
