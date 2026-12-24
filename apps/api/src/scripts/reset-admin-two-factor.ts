import { pathToFileURL } from "node:url";
import { AuditModule, AuthAction, UserRole } from "@chonna/shared";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { User } from "../models/user.model.js";
import { recordAudit } from "../services/audit.service.js";
import { revokeAllForUser } from "../services/session.service.js";

/**
 * Rescue for the mandatory 2FA: there is no reconfigure or disable by API, so an admin who enrolled
 * on a device they lost uses this script (it needs infrastructure access, which is the authorization
 * barrier). It wipes the whole 2FA state, including any lockout, and revokes the account's sessions:
 * resetting without revoking would leave a session on the lost device usable. The admin enrolls again
 * on the next login.
 */

const EMAIL_FLAG_PREFIX = "--email=";
const FORCE_FLAG = "--force";

interface ResetAdminTwoFactorOptions {
  email: string;
}

interface ResetAdminTwoFactorResult {
  outcome: "reset" | "not-found";
}

async function resetAdminTwoFactor(
  options: ResetAdminTwoFactorOptions,
): Promise<ResetAdminTwoFactorResult> {
  const email = options.email.trim().toLowerCase();
  const admin = await User.findOne({ email, role: UserRole.ADMIN });
  if (!admin) return { outcome: "not-found" };

  await User.updateOne({ _id: admin._id }, { $set: { twoFactor: { enabled: false } } });
  await revokeAllForUser(admin._id);
  await recordAudit({
    module: AuditModule.AUTH,
    action: AuthAction.TWO_FACTOR_RESET,
    actorType: "system",
    targetId: admin._id,
  });
  return { outcome: "reset" };
}

/** CLI: `node dist/scripts/reset-admin-two-factor.js --email=admin@ejemplo.com [--force in production]`. */
async function main(): Promise<void> {
  const emailArg = process.argv.find((arg) => arg.startsWith(EMAIL_FLAG_PREFIX));
  const email = emailArg?.slice(EMAIL_FLAG_PREFIX.length).trim();
  if (!email) {
    throw new Error(
      `Uso: reset-admin-two-factor ${EMAIL_FLAG_PREFIX}admin@ejemplo.com [${FORCE_FLAG}]`,
    );
  }
  if (env.isProduction && !process.argv.includes(FORCE_FLAG)) {
    throw new Error(
      `Reset rehusado en producción. Pasa ${FORCE_FLAG} si de verdad quieres correrlo aquí.`,
    );
  }

  await connectDatabase();
  try {
    const result = await resetAdminTwoFactor({ email });
    if (result.outcome === "not-found") {
      logger.warn("No se encontró un admin con ese correo");
    } else {
      logger.info(
        "2FA reseteado y sesiones revocadas; el admin deberá enrolar de nuevo en su próximo login",
      );
    }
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
      logger.error({ err: error }, "Falló el reset de 2FA de admin");
      process.exit(1);
    });
}

export { resetAdminTwoFactor };
export type { ResetAdminTwoFactorOptions, ResetAdminTwoFactorResult };
