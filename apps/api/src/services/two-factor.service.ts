import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";
import type { Types } from "mongoose";
import { AuditModule, AuthAction, ErrorCode } from "@chonna/shared";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/app-error.js";
import { decryptSecret, encryptSecret } from "../utils/crypto.js";
import { recordAudit } from "./audit.service.js";
import type { SessionMeta } from "./session.service.js";

/**
 * TOTP second factor for admins (BACKEND_SECURITY §2). Secret encrypted at rest, two-step
 * activation, and a single gate (`assertValidCode`) for every code check.
 *
 * 2FA is only configured through the forced enrollment at login (`ensureEnrollmentSecret` +
 * `enableTwoFactor`). There is no reconfigure or disable by API: reconfiguring would switch off the
 * active factor before the new one is confirmed. To recover an account use the `2fa:reset-admin`
 * script (needs infrastructure access).
 */

const ISSUER = "Chonna Estudio";
const ENROLLMENT_WINDOW_MS = 15 * 60 * 1000;

// otplib v13 works in seconds. +-30 s tolerance accepts the adjacent period (device clock drift).
const TOTP_STEP_SECONDS = 30;
const EPOCH_TOLERANCE_SECONDS = 30;

// Limits are PER ACCOUNT, not per IP: a 6-digit code with a +-1 step window is guessable with ~3 in
// a million attempts, and IP limits do not stop rotating IPs or a stolen pending token.
const MAX_CODE_ATTEMPTS = 5;
const CODE_WINDOW_MS = 15 * 60 * 1000;
const CODE_LOCK_MS = 15 * 60 * 1000;

interface SetupResult {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

async function buildSetupResult(email: string, secret: string): Promise<SetupResult> {
  const otpauthUrl = generateURI({ issuer: ISSUER, label: email, secret });
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
  return { secret, otpauthUrl, qrCodeDataUrl };
}

/**
 * Secret for the mandatory pre-auth enrollment of an admin without 2FA. Idempotent: a pending
 * secret younger than 15 minutes is reused instead of rotated, otherwise anyone with just the
 * password could call this in a loop and the real admin would never finish scanning a QR that stays
 * valid (a DoS: with no 2FA there is no session either). Never touches an account with 2FA on.
 */
async function ensureEnrollmentSecret(userId: Types.ObjectId | string): Promise<SetupResult> {
  const user = await User.findById(userId).select("+twoFactor.secret");
  if (!user) throw new AppError("Usuario no encontrado", 404);

  if (user.twoFactor.enabled) {
    throw new AppError(
      "Esta cuenta ya tiene la verificación en dos pasos activa",
      409,
      undefined,
      ErrorCode.TWO_FACTOR_ALREADY_ENABLED,
    );
  }

  const pendingSince = user.twoFactor.pendingSince;
  const withinWindow =
    pendingSince != null && Date.now() - pendingSince.getTime() < ENROLLMENT_WINDOW_MS;
  if (user.twoFactor.secret && withinWindow) {
    return buildSetupResult(user.email, decryptSecret(user.twoFactor.secret));
  }

  const secret = generateSecret();
  await User.updateOne(
    { _id: userId, "twoFactor.enabled": false },
    {
      $set: {
        "twoFactor.secret": encryptSecret(secret),
        "twoFactor.pendingSince": new Date(),
      },
      $unset: { "twoFactor.lastUsedStep": "" },
    },
  );
  return buildSetupResult(user.email, secret);
}

async function loadDecryptedSecret(userId: Types.ObjectId | string): Promise<{
  secret: string;
  encrypted: string;
  enabled: boolean;
  pendingSince: Date | undefined;
}> {
  const user = await User.findById(userId).select("+twoFactor.secret");
  if (!user?.twoFactor.secret) {
    throw new AppError("La verificación en dos pasos no está configurada", 400);
  }
  return {
    secret: decryptSecret(user.twoFactor.secret),
    encrypted: user.twoFactor.secret,
    enabled: user.twoFactor.enabled,
    pendingSince: user.twoFactor.pendingSince,
  };
}

function enrollmentExpiredError(): AppError {
  return new AppError("La configuración venció, vuelve a escanear el código QR", 400);
}

function lockedOutError(): AppError {
  return new AppError(
    "Demasiados intentos con el código, intenta de nuevo en 15 minutos",
    429,
    undefined,
    ErrorCode.TWO_FACTOR_LOCKED,
  );
}

/**
 * Single gate for TOTP codes. Three defenses, in order:
 *
 * 1. Reserve the attempt BEFORE looking at the code with one atomic DB update, so parallel requests
 *    cannot slip between "read the counter" and "add the failure". The attempt that crosses the
 *    limit locks the account for 15 minutes and not even the right code passes.
 * 2. Verify the code and get the exact TOTP step it was valid for.
 * 3. Accept each step once (`lastUsedStep` only moves forward): a spied or already used code is
 *    useless. A replayed code counts as a failed attempt.
 *
 * A success resets the counters.
 */
async function assertValidCode(
  userId: Types.ObjectId | string,
  secret: string,
  code: string,
  meta: SessionMeta,
): Promise<void> {
  const now = new Date();
  const windowExpiredBefore = new Date(now.getTime() - CODE_WINDOW_MS);
  const windowIsOver = {
    $or: [
      { $eq: [{ $ifNull: ["$twoFactor.failureWindowStart", null] }, null] },
      { $lt: ["$twoFactor.failureWindowStart", windowExpiredBefore] },
    ],
  };

  const reserved = await User.findOneAndUpdate(
    {
      _id: userId,
      $or: [
        { "twoFactor.lockedUntil": { $exists: false } },
        { "twoFactor.lockedUntil": null },
        { "twoFactor.lockedUntil": { $lte: now } },
      ],
    },
    [
      {
        $set: {
          "twoFactor.failedAttempts": {
            $cond: [windowIsOver, 1, { $add: [{ $ifNull: ["$twoFactor.failedAttempts", 0] }, 1] }],
          },
          "twoFactor.failureWindowStart": {
            $cond: [windowIsOver, now, "$twoFactor.failureWindowStart"],
          },
        },
      },
      {
        $set: {
          "twoFactor.lockedUntil": {
            $cond: [
              { $gt: ["$twoFactor.failedAttempts", MAX_CODE_ATTEMPTS] },
              new Date(now.getTime() + CODE_LOCK_MS),
              "$twoFactor.lockedUntil",
            ],
          },
        },
      },
    ],
    { returnDocument: "after", updatePipeline: true },
  );

  const auditMeta = {
    ...(meta.ip ? { ip: meta.ip } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  };

  // No document: the account was already locked (the filter did not let it through).
  if (!reserved) throw lockedOutError();

  if ((reserved.twoFactor.failedAttempts ?? 0) > MAX_CODE_ATTEMPTS) {
    // Only the attempt that crosses the limit audits: later ones never get here.
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.TWO_FACTOR_LOCKED,
      actorId: userId,
      targetId: userId,
      ...auditMeta,
    });
    throw lockedOutError();
  }

  // One instant to verify AND derive the step, so the step cannot change between the two.
  const epoch = Math.floor(Date.now() / 1000);
  const result = verifySync({
    secret,
    token: code,
    epoch,
    epochTolerance: EPOCH_TOLERANCE_SECONDS,
  });
  if (!result.valid) {
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.TWO_FACTOR_FAILED,
      actorId: userId,
      targetId: userId,
      ...auditMeta,
    });
    throw new AppError(
      "El código no es correcto",
      401,
      undefined,
      ErrorCode.TWO_FACTOR_INVALID_CODE,
    );
  }

  const step = Math.floor(epoch / TOTP_STEP_SECONDS) + result.delta;
  const accepted = await User.updateOne(
    {
      _id: userId,
      $or: [
        { "twoFactor.lastUsedStep": { $exists: false } },
        { "twoFactor.lastUsedStep": { $lt: step } },
      ],
    },
    {
      $set: { "twoFactor.lastUsedStep": step },
      $unset: {
        "twoFactor.failedAttempts": "",
        "twoFactor.failureWindowStart": "",
        "twoFactor.lockedUntil": "",
      },
    },
  );
  if (accepted.modifiedCount === 0) {
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.TWO_FACTOR_FAILED,
      actorId: userId,
      targetId: userId,
      ...auditMeta,
    });
    throw new AppError(
      "Ese código ya se usó, espera al siguiente",
      401,
      undefined,
      ErrorCode.TWO_FACTOR_CODE_REUSED,
    );
  }
}

/** Never turns 2FA on without proving the admin can produce a valid code. */
async function enableTwoFactor(
  userId: Types.ObjectId | string,
  code: string,
  meta: SessionMeta = {},
): Promise<void> {
  const { secret, encrypted, enabled, pendingSince } = await loadDecryptedSecret(userId);
  // With 2FA already on, "enabling" would only reveal whether a code is valid (200 vs 401).
  if (enabled) {
    throw new AppError(
      "Esta cuenta ya tiene la verificación en dos pasos activa",
      409,
      undefined,
      ErrorCode.TWO_FACTOR_ALREADY_ENABLED,
    );
  }
  // A secret handed out long ago must not be redeemable: the same 15-minute window as `begin`.
  if (!pendingSince || Date.now() - pendingSince.getTime() >= ENROLLMENT_WINDOW_MS) {
    throw enrollmentExpiredError();
  }
  await assertValidCode(userId, secret, code, meta);

  // Tied to the exact secret that was verified: if a parallel `begin` rotated it in between, 2FA
  // must not turn on with a secret the admin never saw.
  const enabledNow = await User.updateOne(
    { _id: userId, "twoFactor.enabled": false, "twoFactor.secret": encrypted },
    { $set: { "twoFactor.enabled": true }, $unset: { "twoFactor.pendingSince": "" } },
  );
  if (enabledNow.modifiedCount === 0) throw enrollmentExpiredError();
  await recordAudit({
    module: AuditModule.AUTH,
    action: AuthAction.TWO_FACTOR_ENABLED,
    actorId: userId,
    targetId: userId,
    ...(meta.ip ? { ip: meta.ip } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });
}

/** Login second step: the account must already have 2FA enabled. */
async function verifyTwoFactorCode(
  userId: Types.ObjectId | string,
  code: string,
  meta: SessionMeta = {},
): Promise<void> {
  const { secret, enabled } = await loadDecryptedSecret(userId);
  if (!enabled)
    throw new AppError("La verificación en dos pasos no está activa en esta cuenta", 400);
  await assertValidCode(userId, secret, code, meta);
}

export { ensureEnrollmentSecret, enableTwoFactor, verifyTwoFactorCode };
export type { SetupResult };
