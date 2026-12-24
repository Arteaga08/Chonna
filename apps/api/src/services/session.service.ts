import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { AuditModule, AuthAction, ErrorCode } from "@chonna/shared";
import { env } from "../config/env.js";
import { Session } from "../models/session.model.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/app-error.js";
import { generateRawToken, hashRefreshToken } from "../utils/crypto.js";
import { recordAudit } from "./audit.service.js";

/**
 * Revocable refresh tokens with atomic rotation and reuse detection (BACKEND_SECURITY §11).
 * All session logic lives here; the controller only moves the token between cookie and service.
 */

interface SessionMeta {
  userAgent?: string | undefined;
  ip?: string | undefined;
}

interface IssuedSession {
  rawToken: string;
  expiresAt: Date;
  userId: Types.ObjectId;
  sessionVersion: number;
}

const EXPIRED_MESSAGE = "Tu sesión expiró, inicia sesión de nuevo";

function refreshExpiresAt(): Date {
  return new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
}

async function issueSession(
  userId: Types.ObjectId | string,
  sessionVersion: number,
  meta: SessionMeta = {},
  familyId: string = randomUUID(),
): Promise<IssuedSession> {
  const rawToken = generateRawToken();
  const expiresAt = refreshExpiresAt();
  const objectId = new Types.ObjectId(userId);

  await Session.create({
    userId: objectId,
    tokenHash: hashRefreshToken(rawToken),
    familyId,
    sessionVersion,
    userAgent: meta.userAgent?.slice(0, 200),
    expiresAt,
  });

  return { rawToken, expiresAt, userId: objectId, sessionVersion };
}

/**
 * Kills a whole family after a reuse. Every session of the family gets `compromisedAt` (even the
 * already-rotated ones) so a rotation that is still in flight can notice it lost the race and undo
 * its freshly issued session; live ones are also revoked.
 */
async function compromiseFamily(familyId: string): Promise<void> {
  const now = new Date();
  await Session.updateMany({ familyId }, { $set: { compromisedAt: now } });
  await Session.updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: now } });
}

/**
 * Atomic rotation: one `findOneAndUpdate` conditioned on `revokedAt: null` decides who wins when
 * two requests carry the same refresh token. Anything that loses (or any later reuse of an already
 * rotated token) compromises the whole family, not just that token. After issuing the new session
 * the winner re-checks the family, so a loser that revoked "too early" cannot leave a live session.
 */
async function rotateSession(rawToken: string, meta: SessionMeta = {}): Promise<IssuedSession> {
  const tokenHash = hashRefreshToken(rawToken);
  const now = new Date();

  const claimed = await Session.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { revokedAt: now, rotatedAt: now } },
  );

  if (!claimed) {
    const existing = await Session.findOne({ tokenHash });
    // One incident, one audit entry: tokens of a family already marked compromised just get a 401.
    if (existing?.revokedAt && !existing.compromisedAt) {
      await compromiseFamily(existing.familyId);
      await recordAudit({
        module: AuditModule.AUTH,
        action: AuthAction.SESSION_REUSE_DETECTED,
        actorId: existing.userId,
        targetId: existing.userId,
        ...(meta.ip ? { ip: meta.ip } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      });
    }
    throw new AppError(EXPIRED_MESSAGE, 401, undefined, ErrorCode.SESSION_EXPIRED);
  }

  const issued = await issueSession(claimed.userId, claimed.sessionVersion, meta, claimed.familyId);

  if (await Session.exists({ familyId: claimed.familyId, compromisedAt: { $ne: null } })) {
    await compromiseFamily(claimed.familyId);
    throw new AppError(EXPIRED_MESSAGE, 401, undefined, ErrorCode.SESSION_EXPIRED);
  }

  return issued;
}

/** Revokes one session by its raw token. Returns the owner if something was revoked. */
async function revokeSession(rawToken: string): Promise<Types.ObjectId | undefined> {
  const revoked = await Session.findOneAndUpdate(
    { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  return revoked?.userId;
}

/**
 * Closes every live session and bumps `sessionVersion`: the latter is what instantly invalidates
 * the access tokens already issued (JWTs are not revocable by themselves, see middlewares/protect).
 */
async function revokeAllForUser(userId: Types.ObjectId | string): Promise<void> {
  await Promise.all([
    Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    User.updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } }),
  ]);
}

export { issueSession, rotateSession, revokeSession, revokeAllForUser };
export type { IssuedSession, SessionMeta };
