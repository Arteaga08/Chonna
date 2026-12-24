import { pathToFileURL } from "node:url";
import { AuditModule, AuthAction, UserRole } from "@chonna/shared";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { logger } from "../config/logger.js";
import { User } from "../models/user.model.js";
import { recordAudit } from "../services/audit.service.js";
import { revokeAllForUser } from "../services/session.service.js";

/**
 * One-off deploy step: revokes the sessions of any admin without active 2FA. It is an optimization,
 * not the security mechanism: `protect` and `refresh` already reject an admin without 2FA on their
 * next request. Running it closes those sessions immediately instead of waiting for them to lapse.
 * Run it AFTER deploying the backend with the guard active, never before.
 */

interface RevokeAdminsWithoutTwoFactorResult {
  revokedCount: number;
}

async function revokeAdminsWithoutTwoFactor(): Promise<RevokeAdminsWithoutTwoFactorResult> {
  const admins = await User.find({ role: UserRole.ADMIN, "twoFactor.enabled": false }).select(
    "_id",
  );
  for (const admin of admins) {
    await revokeAllForUser(admin._id);
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.ADMIN_SESSIONS_REVOKED,
      actorType: "system",
      targetId: admin._id,
    });
  }
  return { revokedCount: admins.length };
}

async function main(): Promise<void> {
  await connectDatabase();
  try {
    const result = await revokeAdminsWithoutTwoFactor();
    logger.info({ revokedCount: result.revokedCount }, "Sesiones de admins sin 2FA revocadas");
  } finally {
    await disconnectDatabase();
  }
}

const isMainModule =
  process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main()
    .then(() => process.exit(0))
    .catch((error: unknown) => {
      logger.error({ err: error }, "Falló la revocación de admins sin 2FA");
      process.exit(1);
    });
}

export { revokeAdminsWithoutTwoFactor };
export type { RevokeAdminsWithoutTwoFactorResult };
