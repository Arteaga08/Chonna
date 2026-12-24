import type { AdminAction, AuditModule } from "../enums/audit.js";
import type { AuthAction } from "../enums/auth-action.js";
import type { ActorRef } from "./lead.js";

type AuditAction = AuthAction | AdminAction;

/** Activity entry as the panel sees it: no IP hash, no user agent. */
interface AuditLogEntry {
  id: string;
  action: AuditAction;
  module: AuditModule;
  actorType: "user" | "system";
  actor: ActorRef | null;
  targetId: string | null;
  metadata: Record<string, string | number | boolean> | null;
  createdAt: string;
}

export type { AuditAction, AuditLogEntry };
