import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { logger } from "../config/logger.js";
import { models } from "../models/index.js";

/**
 * Index sync as a deploy step: it replaces the `autoIndex` that `config/db.ts` turns off in
 * production. Run it as the Railway pre-deploy command, BEFORE cutting traffic to the new code: a
 * non-zero exit aborts the deploy instead of leaving the DB without the unique indexes that back
 * real invariants (one account per email, one session per token hash).
 *
 * `createIndexes()` only ADDS: it never drops or rebuilds an existing index. A blind Mongoose
 * `syncIndexes()` would drop and recreate any index whose definition changed, leaving a window
 * without the unique index. `diffIndexes()` reports stray indexes without touching them; dropping
 * them needs the explicit `--prune` flag.
 *
 * The core opens no connection of its own: tests reuse the shared one (reconnecting would point
 * mongoose at the placeholder test URI).
 */

const PRUNE_FLAG = "--prune";

interface SyncIndexesOptions {
  /** If true, drops the stray indexes reported by `diffIndexes()`. */
  prune: boolean;
}

interface SyncIndexesResult {
  /** True if any model failed creating or diffing its indexes. */
  hadFailure: boolean;
}

async function syncIndexes(options: SyncIndexesOptions): Promise<SyncIndexesResult> {
  let hadFailure = false;

  for (const model of models) {
    // `modelName` is read inside the try: a malformed entry must not abort the loop for the others.
    let modelName = "(modelo desconocido)";

    try {
      modelName = model.modelName;
      await model.createIndexes();
      logger.info({ model: modelName }, "Índices creados o confirmados");
    } catch (error) {
      hadFailure = true;
      logger.error({ model: modelName, err: error }, "Falló la creación de índices");
      // One conflicting model must not hide failures in the rest; the final result still flags it.
      continue;
    }

    try {
      const diff = await model.diffIndexes();
      if (diff.toDrop.length > 0) {
        logger.warn(
          { model: modelName, toDrop: diff.toDrop },
          options.prune
            ? "Borrando índices sobrantes (--prune)"
            : "Índices sobrantes detectados: no se borran sin --prune",
        );
        if (options.prune) {
          await model.cleanIndexes({ toDrop: diff.toDrop });
        }
      }
    } catch (error) {
      hadFailure = true;
      logger.error({ model: modelName, err: error }, "Falló el diff o el borrado de índices");
    }
  }

  return { hadFailure };
}

/** CLI / pre-deploy: `node dist/scripts/sync-indexes.js [--prune]`. */
async function main(): Promise<void> {
  const prune = process.argv.includes(PRUNE_FLAG);

  await connectDatabase();
  let hadFailure: boolean;
  try {
    ({ hadFailure } = await syncIndexes({ prune }));
  } finally {
    await disconnectDatabase();
  }

  if (hadFailure) {
    throw new Error("El sync de índices terminó con errores: revisa el log de arriba.");
  }
}

// Only auto-runs when executed directly (CLI / pre-deploy): `pathToFileURL` so a symlinked cwd
// (bind mounts, `railway ssh`) still matches and the script never silently no-ops.
const isMainModule =
  process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main()
    .then(() => {
      logger.info("Sync de índices completado");
      process.exit(0);
    })
    .catch((error: unknown) => {
      logger.error({ err: error }, "Falló el sync de índices");
      process.exit(1);
    });
}

export { syncIndexes };
export type { SyncIndexesOptions, SyncIndexesResult };
