import type { Types } from "mongoose";
import type { AuditAction, AuditLogEntry, AuditModule, PaginationMeta } from "@chonna/shared";
import { logger } from "../config/logger.js";
import { AuditLog, USER_AGENT_MAX_LENGTH, type AuditActorType } from "../models/audit-log.model.js";
import { hmacIp } from "../utils/crypto.js";
import { toActorRef, type PopulatedActor } from "../utils/actor-ref.js";
import { buildMeta } from "../utils/parse-list-query.js";

/**
 * Best-effort audit writer: a failed write is logged and swallowed, never thrown, so it can never
 * take down the request it describes (BACKEND_SECURITY §10). The IP is stored only as an HMAC and
 * the user agent trimmed. Never pass emails, tokens, codes, passwords or field values in `metadata`.
 */

interface RecordAuditInput {
  module: AuditModule;
  action: AuditAction;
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
      module: input.module,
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

interface ListAuditLogsInput {
  page?: number;
  limit?: number;
  module?: AuditModule;
  action?: AuditAction;
  actorId?: string;
  from?: Date;
  to?: Date;
}

const DEFAULT_LIMIT = 20;

/** Panel activity view: newest first, filtered by explicit fields only (never a raw query). */
async function listAuditLogs(
  input: ListAuditLogsInput,
): Promise<{ items: AuditLogEntry[]; meta: PaginationMeta }> {
  const page = input.page ?? 1;
  const limit = input.limit ?? DEFAULT_LIMIT;

  const filter: Record<string, unknown> = {};
  if (input.module) filter.module = input.module;
  if (input.action) filter.action = input.action;
  if (input.actorId) filter.actorId = input.actorId;
  if (input.from || input.to) {
    filter.createdAt = {
      ...(input.from ? { $gte: input.from } : {}),
      ...(input.to ? { $lte: input.to } : {}),
    };
  }

  const [docs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("-ipHash -userAgent")
      .populate<{ actorId: PopulatedActor | null }>("actorId", "firstName paternalLastName")
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  const items: AuditLogEntry[] = docs.map((doc) => ({
    id: doc._id.toString(),
    action: doc.action,
    module: doc.module,
    actorType: doc.actorType,
    actor: toActorRef(doc.actorId),
    targetId: doc.targetId ? doc.targetId.toString() : null,
    metadata: doc.metadata ?? null,
    createdAt: doc.createdAt.toISOString(),
  }));

  return { items, meta: buildMeta(total, { page, limit }) };
}

export { recordAudit, listAuditLogs };
export type { RecordAuditInput, ListAuditLogsInput };
