import bcrypt from "bcrypt";
import type { Types } from "mongoose";
import {
  AuditModule,
  AuthAction,
  ErrorCode,
  type PublicUser,
  type TwoFactorEnrollment,
} from "@chonna/shared";
import { SALT_ROUNDS, User, type UserDocument } from "../models/user.model.js";
import { AppError } from "../utils/app-error.js";
import {
  signAccessToken,
  signPendingEnrollmentToken,
  signPendingTwoFactorToken,
} from "../utils/jwt.js";
import { recordAudit } from "./audit.service.js";
import {
  issueSession,
  revokeAllForUser,
  revokeSession,
  rotateSession,
  type SessionMeta,
} from "./session.service.js";
import {
  enableTwoFactor,
  ensureEnrollmentSecret,
  verifyTwoFactorCode,
} from "./two-factor.service.js";

/**
 * Login (password step), the second step (2FA code or forced enrollment), refresh, logout and "me".
 * All business logic lives here; auth.controller only translates HTTP.
 *
 * The password step NEVER issues a session: it returns a short-lived pending token, either for the
 * code step (account has 2FA) or for the forced enrollment (account has none). A session exists only
 * after a valid TOTP code (BACKEND_SECURITY §2).
 *
 * Generic message for a wrong password AND an unknown email, plus a decoy bcrypt compare when the
 * account does not exist so response time does not reveal it either (§1 and the timing-oracle note).
 */

const GENERIC_LOGIN_ERROR = "Correo o contraseña incorrectos";
const INVALID_PENDING_MESSAGE = "Tu inicio de sesión ya no es válido, vuelve a empezar";
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("dummy-timing-oracle-guard", SALT_ROUNDS);

interface LoginInput {
  email: string;
  password: string;
}

interface AuthenticatedSession {
  accessToken: string;
  refreshToken: string;
}

/** A union by `outcome`, not optional booleans: an impossible state is not representable. */
type LoginResult =
  | { outcome: "twoFactorRequired"; pendingToken: string }
  | { outcome: "twoFactorSetupRequired"; pendingToken: string };

interface SessionResult {
  session: AuthenticatedSession;
  user: PublicUser;
}

function auditMeta(meta: SessionMeta) {
  return {
    ...(meta.ip ? { ip: meta.ip } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  };
}

/** The single place that decides which User fields cross to the client. */
function buildPublicUser(user: {
  _id: Types.ObjectId;
  email: string;
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  role: PublicUser["role"];
}): PublicUser {
  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.firstName,
    paternalLastName: user.paternalLastName,
    maternalLastName: user.maternalLastName,
    role: user.role,
  };
}

function invalidPendingError(): AppError {
  return new AppError(INVALID_PENDING_MESSAGE, 401, undefined, ErrorCode.PENDING_LOGIN_MISSING);
}

function unauthenticatedError(): AppError {
  return new AppError("No autenticado", 401, undefined, ErrorCode.UNAUTHENTICATED);
}

async function issueAuthenticatedSession(
  user: Pick<UserDocument, "_id" | "role" | "sessionVersion">,
  meta: SessionMeta,
): Promise<AuthenticatedSession> {
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sessionVersion: user.sessionVersion,
  });
  const { rawToken } = await issueSession(user._id, user.sessionVersion, meta);
  return { accessToken, refreshToken: rawToken };
}

async function login(input: LoginInput, meta: SessionMeta): Promise<LoginResult> {
  const user = await User.findOne({ email: input.email }).select("+password");

  if (!user) {
    await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.LOGIN_FAILED,
      ...auditMeta(meta),
    });
    throw new AppError(GENERIC_LOGIN_ERROR, 401, undefined, ErrorCode.INVALID_CREDENTIALS);
  }

  if (!(await user.comparePassword(input.password))) {
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.LOGIN_FAILED,
      actorId: user._id,
      targetId: user._id,
      ...auditMeta(meta),
    });
    throw new AppError(GENERIC_LOGIN_ERROR, 401, undefined, ErrorCode.INVALID_CREDENTIALS);
  }

  const claims = { sub: user._id.toString(), sessionVersion: user.sessionVersion };

  if (user.twoFactor.enabled) {
    return { outcome: "twoFactorRequired", pendingToken: signPendingTwoFactorToken(claims) };
  }

  // Distinct purpose on purpose (see utils/jwt.ts): this token can enroll, never answer a 2FA challenge.
  return { outcome: "twoFactorSetupRequired", pendingToken: signPendingEnrollmentToken(claims) };
}

async function completeTwoFactorLogin(
  userId: string,
  sessionVersion: number,
  code: string,
  meta: SessionMeta,
): Promise<SessionResult> {
  const user = await User.findById(userId);
  // Re-check against the DB: the pending token lives 5 minutes, enough for a mass revocation or a
  // 2FA reset to happen in between.
  if (!user || user.sessionVersion !== sessionVersion || !user.twoFactor.enabled) {
    throw invalidPendingError();
  }

  await verifyTwoFactorCode(user._id, code, meta);

  const session = await issueAuthenticatedSession(user, meta);
  await recordAudit({
    module: AuditModule.AUTH,
    action: AuthAction.LOGIN_SUCCEEDED,
    actorId: user._id,
    targetId: user._id,
    metadata: { via: "twoFactor" },
    ...auditMeta(meta),
  });
  return { session, user: buildPublicUser(user) };
}

/** Both enrollment steps re-verify version and 2FA state against the DB, not just the token. */
async function assertPendingEnrollment(
  userId: string,
  sessionVersion: number,
): Promise<UserDocument> {
  const user = await User.findById(userId);
  if (!user || user.sessionVersion !== sessionVersion) throw invalidPendingError();
  if (user.twoFactor.enabled) {
    throw new AppError(
      "Esta cuenta ya tiene la verificación en dos pasos activa, inicia sesión de nuevo",
      409,
      undefined,
      ErrorCode.TWO_FACTOR_ALREADY_ENABLED,
    );
  }
  return user;
}

async function beginTwoFactorEnrollment(
  userId: string,
  sessionVersion: number,
): Promise<TwoFactorEnrollment> {
  const user = await assertPendingEnrollment(userId, sessionVersion);
  const result = await ensureEnrollmentSecret(user._id);
  return {
    otpauthUrl: result.otpauthUrl,
    qrCodeDataUrl: result.qrCodeDataUrl,
    manualEntryKey: result.secret,
  };
}

async function completeTwoFactorEnrollment(
  userId: string,
  sessionVersion: number,
  code: string,
  meta: SessionMeta,
): Promise<SessionResult> {
  const user = await assertPendingEnrollment(userId, sessionVersion);

  await enableTwoFactor(user._id, code, meta);

  const session = await issueAuthenticatedSession(user, meta);
  // TWO_FACTOR_ENABLED is already audited by enableTwoFactor; this redeem also issues a session, and
  // without this entry there would be admin logins with no trace.
  await recordAudit({
    module: AuditModule.AUTH,
    action: AuthAction.LOGIN_SUCCEEDED,
    actorId: user._id,
    targetId: user._id,
    metadata: { via: "enrollment" },
    ...auditMeta(meta),
  });
  return { session, user: buildPublicUser(user) };
}

/**
 * Rotates the refresh token and signs a new access token. The user is re-validated AFTER rotating;
 * if the account is gone or has no 2FA, the session that was just issued is revoked again.
 */
async function refreshSession(
  rawRefreshToken: string,
  meta: SessionMeta,
): Promise<AuthenticatedSession> {
  const rotated = await rotateSession(rawRefreshToken, meta);
  const user = await User.findById(rotated.userId);

  // A mass revocation (logout-all, 2FA reset, seed overwrite) bumps the user's `sessionVersion`. A
  // refresh that raced it can end up with a live session the revocation missed; its stored version
  // is stale, so it is refused here and the session just issued is revoked again.
  if (!user || !user.twoFactor.enabled || user.sessionVersion !== rotated.sessionVersion) {
    await revokeSession(rotated.rawToken);
    throw new AppError(
      "Tu sesión expiró, inicia sesión de nuevo",
      401,
      undefined,
      ErrorCode.SESSION_EXPIRED,
    );
  }

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sessionVersion: user.sessionVersion,
  });
  return { accessToken, refreshToken: rotated.rawToken };
}

async function logout(rawRefreshToken: string | undefined, meta: SessionMeta): Promise<void> {
  if (!rawRefreshToken) return;
  const owner = await revokeSession(rawRefreshToken);
  if (owner) {
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.LOGOUT,
      actorId: owner,
      targetId: owner,
      ...auditMeta(meta),
    });
  }
}

async function logoutAll(userId: Types.ObjectId | string, meta: SessionMeta): Promise<void> {
  await revokeAllForUser(userId);
  await recordAudit({
    module: AuditModule.AUTH,
    action: AuthAction.LOGOUT_ALL,
    actorId: userId,
    targetId: userId,
    ...auditMeta(meta),
  });
}

async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await User.findById(userId);
  if (!user) throw unauthenticatedError();
  return buildPublicUser(user);
}

export {
  login,
  completeTwoFactorLogin,
  beginTwoFactorEnrollment,
  completeTwoFactorEnrollment,
  refreshSession,
  logout,
  logoutAll,
  getCurrentUser,
  buildPublicUser,
  GENERIC_LOGIN_ERROR,
};
export type { LoginInput, LoginResult, AuthenticatedSession, SessionResult };
