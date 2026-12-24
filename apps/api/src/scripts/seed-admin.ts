import { pathToFileURL } from "node:url";
import { AuditModule, AuthAction, UserRole } from "@chonna/shared";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { User } from "../models/user.model.js";
import { recordAudit } from "../services/audit.service.js";
import { revokeAllForUser } from "../services/session.service.js";
import { adminSeedSchema } from "../validators/auth.validator.js";
import { joiValidationOptions } from "../validators/joi-messages.js";

/**
 * Idempotent admin seed (there is no registration: accounts are injected by script). Refuses to run
 * in production without `--force`, and there an EXISTING admin is only touched with
 * `--overwrite-existing`: a habitual second run must not silently reset the real admin's password.
 * Outside production overwriting is allowed (normal dev behavior). Overwriting also revokes the
 * account's sessions and bumps `sessionVersion`. It never touches the 2FA state: use `2fa:reset-admin`.
 *
 * The core takes explicit values and does not open its own connection, so tests reuse the shared one
 * and never depend on rebuilding the frozen `env`.
 */

const FORCE_FLAG = "--force";
const OVERWRITE_EXISTING_FLAG = "--overwrite-existing";

interface SeedAdminOptions {
  email: string;
  password: string;
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  allowOverwriteExisting: boolean;
}

interface SeedAdminResult {
  outcome: "created" | "updated";
}

async function seedAdmin(options: SeedAdminOptions): Promise<SeedAdminResult> {
  const { allowOverwriteExisting, ...fields } = options;
  const { error, value } = adminSeedSchema.validate(fields, joiValidationOptions);
  if (error) throw new Error(error.details.map((detail) => detail.message).join(". "));

  const existing = await User.findOne({ email: value.email }).select("+password");

  if (existing) {
    if (!allowOverwriteExisting) {
      throw new Error(
        `Ya existe un admin con ese correo: el seed no lo toca sin ${OVERWRITE_EXISTING_FLAG}.`,
      );
    }
    existing.password = value.password;
    existing.firstName = value.firstName;
    existing.paternalLastName = value.paternalLastName;
    existing.maternalLastName = value.maternalLastName;
    existing.role = UserRole.ADMIN;
    await existing.save();
    await revokeAllForUser(existing._id);
    await recordAudit({
      module: AuditModule.AUTH,
      action: AuthAction.ADMIN_SEEDED,
      actorType: "system",
      targetId: existing._id,
      metadata: { outcome: "updated" },
    });
    logger.info("Admin existente actualizado por el seed");
    return { outcome: "updated" };
  }

  const created = await User.create({
    email: value.email,
    password: value.password,
    firstName: value.firstName,
    paternalLastName: value.paternalLastName,
    maternalLastName: value.maternalLastName,
    role: UserRole.ADMIN,
  });
  await recordAudit({
    module: AuditModule.AUTH,
    action: AuthAction.ADMIN_SEEDED,
    actorType: "system",
    targetId: created._id,
    metadata: { outcome: "created" },
  });
  logger.info("Admin creado por el seed");
  return { outcome: "created" };
}

/** CLI: `node dist/scripts/seed-admin.js --force [--overwrite-existing]` (reads SEED_ADMIN_* from env). */
async function main(): Promise<void> {
  if (env.isProduction && !process.argv.includes(FORCE_FLAG)) {
    throw new Error(
      `Seed rehusado en producción. Pasa ${FORCE_FLAG} si de verdad quieres correrlo aquí.`,
    );
  }

  const { email, password, firstName, paternalLastName, maternalLastName } = env.seedAdmin;
  if (!email || !password || !firstName || !paternalLastName || !maternalLastName) {
    throw new Error(
      "Faltan variables del seed: SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_ADMIN_FIRST_NAME, SEED_ADMIN_PATERNAL_LAST_NAME y SEED_ADMIN_MATERNAL_LAST_NAME.",
    );
  }

  // Same rule as the doc above: always allowed outside production, only with the flag in production.
  const allowOverwriteExisting = env.isProduction
    ? process.argv.includes(OVERWRITE_EXISTING_FLAG)
    : true;

  await connectDatabase();
  try {
    await seedAdmin({
      email,
      password,
      firstName,
      paternalLastName,
      maternalLastName,
      allowOverwriteExisting,
    });
  } finally {
    await disconnectDatabase();
  }
}

// Only auto-runs when executed directly: importing `seedAdmin` from a test must not connect or exit.
// `pathToFileURL` (not a hand-made `file://` string) so a symlinked path still matches.
const isMainModule =
  process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main()
    .then(() => {
      logger.info("Seed de admin completado");
      process.exit(0);
    })
    .catch((error: unknown) => {
      logger.error({ err: error }, "Falló el seed de admin");
      process.exit(1);
    });
}

export { seedAdmin };
export type { SeedAdminOptions, SeedAdminResult };
