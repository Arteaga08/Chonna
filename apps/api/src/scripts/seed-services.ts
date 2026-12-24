import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { logger } from "../config/logger.js";
import { Service } from "../models/service.model.js";

/**
 * Idempotent seed of the five current agency services. Upsert by slug with `$setOnInsert` only: a
 * service that already exists is never touched, so edits made in the panel survive any re-run. It
 * is non-destructive, which is why it needs no `--force` in production. The copy is a starting
 * point to be edited from the panel.
 */

interface DefaultService {
  name: string;
  slug: string;
  tagline: string;
  description: string;
}

const DEFAULT_SERVICES: readonly DefaultService[] = [
  {
    name: "Marketing",
    slug: "marketing",
    tagline: "Estrategias que sí mueven tu negocio",
    description:
      "Planeamos y ejecutamos estrategias de marketing digital con objetivos claros y resultados medibles.",
  },
  {
    name: "Campañas UGC",
    slug: "campanas-ugc",
    tagline: "Contenido real que conecta",
    description:
      "Creamos campañas con contenido generado por creadores reales para que tu marca se sienta cercana y auténtica.",
  },
  {
    name: "Branding",
    slug: "branding",
    tagline: "Marcas con personalidad",
    description:
      "Diseñamos identidades completas: concepto, logo, paleta, tipografía y voz para que tu marca se reconozca a la primera.",
  },
  {
    name: "Manejo de redes sociales",
    slug: "manejo-de-redes-sociales",
    tagline: "Tus redes, siempre vivas",
    description:
      "Planeamos, producimos y publicamos contenido para tus redes, con comunidad y reportes mensuales.",
  },
  {
    name: "Desarrollo web",
    slug: "desarrollo-web",
    tagline: "Sitios que se ven y funcionan increíble",
    description:
      "Diseñamos y desarrollamos sitios rápidos, a la medida y listos para convertir visitas en clientes.",
  },
];

interface SeedServicesResult {
  created: number;
  existing: number;
}

async function seedServices(): Promise<SeedServicesResult> {
  const result = await Service.bulkWrite(
    DEFAULT_SERVICES.map((service, index) => ({
      updateOne: {
        filter: { slug: service.slug },
        update: { $setOnInsert: { ...service, order: index, isActive: true, coverImage: null } },
        upsert: true,
      },
    })),
  );
  const created = result.upsertedCount;
  return { created, existing: DEFAULT_SERVICES.length - created };
}

async function main(): Promise<void> {
  await connectDatabase();
  try {
    const result = await seedServices();
    logger.info(result, "Seed de servicios completado");
  } finally {
    await disconnectDatabase();
  }
}

// Only auto-runs when executed directly: importing `seedServices` from a test must not connect.
const isMainModule =
  process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main()
    .then(() => process.exit(0))
    .catch((error: unknown) => {
      logger.error({ err: error }, "Falló el seed de servicios");
      process.exit(1);
    });
}

export { seedServices, DEFAULT_SERVICES };
export type { SeedServicesResult };
