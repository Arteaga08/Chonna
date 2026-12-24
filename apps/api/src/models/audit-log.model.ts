import { Schema, model, type HydratedDocument, type Model, type Types } from "mongoose";
import { AdminAction, AuditModule, AuthAction, type AuditAction } from "@chonna/shared";

/**
 * Append-only audit trail (BACKEND_SECURITY §10): only `create` is allowed; every update, replace
 * and delete path refuses. Never stores PII or secrets: no plain email, no tokens, no passwords,
 * only ids, an HMAC of the IP and a trimmed user agent. Writing is best-effort (audit.service).
 */

type AuditActorType = "user" | "system";

interface AuditLogAttrs {
  action: AuditAction;
  module: AuditModule;
  actorType: AuditActorType;
  actorId?: Types.ObjectId;
  targetId?: Types.ObjectId;
  ipHash?: string;
  userAgent?: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: Date;
}

type AuditLogDocument = HydratedDocument<AuditLogAttrs>;
type AuditLogModel = Model<AuditLogAttrs>;

const USER_AGENT_MAX_LENGTH = 200;

const AUDIT_ACTIONS: AuditAction[] = [...Object.values(AuthAction), ...Object.values(AdminAction)];

const auditLogSchema = new Schema<AuditLogAttrs, AuditLogModel>(
  {
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    module: { type: String, enum: Object.values(AuditModule), required: true },
    actorType: { type: String, enum: ["user", "system"], required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    targetId: { type: Schema.Types.ObjectId },
    ipHash: { type: String },
    userAgent: { type: String, maxlength: USER_AGENT_MAX_LENGTH },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

function refuse(): never {
  throw new Error("El registro de auditoría es append-only: no se puede modificar ni borrar");
}

auditLogSchema.pre(
  [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "replaceOne",
    "findOneAndReplace",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete",
  ],
  refuse,
);

auditLogSchema.pre("save", function refuseUpdates() {
  if (!this.isNew) refuse();
});

auditLogSchema.pre("deleteOne", { document: true, query: false }, refuse);

const AuditLog = model<AuditLogAttrs, AuditLogModel>("AuditLog", auditLogSchema);

export { AuditLog, USER_AGENT_MAX_LENGTH };
export type { AuditLogDocument, AuditLogAttrs, AuditActorType };
