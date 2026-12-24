import { Schema, model, type HydratedDocument, type Model, type Types } from "mongoose";

/**
 * Refresh tokens: opaque, stored only as an HMAC (never the raw value), with atomic rotation and
 * reuse detection through `familyId` (BACKEND_SECURITY §11). Each successful rotation marks the old
 * session `revokedAt` and creates a new one in the same family; a refresh that arrives already
 * revoked means the family is compromised and all of it is revoked (see session.service).
 *
 * TTL index on `expiresAt`: Mongo cleans expired sessions without a cron.
 */

interface SessionAttrs {
  userId: Types.ObjectId;
  tokenHash: string;
  familyId: string;
  /** The user's `sessionVersion` when the family started; a refresh is refused once it moved on. */
  sessionVersion: number;
  userAgent?: string;
  expiresAt: Date;
  revokedAt?: Date;
  rotatedAt?: Date;
  /** Set on every session of a family once a reuse is detected (see session.service). */
  compromisedAt?: Date;
}

type SessionDocument = HydratedDocument<SessionAttrs>;
type SessionModel = Model<SessionAttrs>;

const sessionSchema = new Schema<SessionAttrs, SessionModel>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    sessionVersion: { type: Number, required: true },
    userAgent: { type: String, maxlength: 200 },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    rotatedAt: { type: Date },
    compromisedAt: { type: Date },
  },
  { timestamps: true },
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Session = model<SessionAttrs, SessionModel>("Session", sessionSchema);

export { Session };
export type { SessionDocument, SessionAttrs };
