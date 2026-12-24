import type { Types } from "mongoose";
import { Project } from "../../src/models/project.model.js";
import { Service } from "../../src/models/service.model.js";

let counter = 0;

function asset(publicId: string, resourceType: "image" | "video" = "image") {
  return {
    publicId,
    resourceType,
    url: `https://res.cloudinary.com/demo/${resourceType}/upload/${publicId}`,
    width: 1200,
    height: 800,
    format: resourceType === "image" ? "webp" : "mp4",
    bytes: 1000,
    duration: resourceType === "video" ? 12 : null,
    alt: resourceType === "image" ? "Descripción" : "",
  };
}

async function createService(
  overrides: Partial<{ name: string; slug: string; isActive: boolean }> = {},
) {
  counter += 1;
  return Service.create({
    name: overrides.name ?? `Servicio ${counter}`,
    slug: overrides.slug ?? `servicio-${counter}`,
    order: counter,
    isActive: overrides.isActive ?? true,
  });
}

/** Inserts a complete project directly (bypassing the API) in the given status. */
async function insertProject(services: Types.ObjectId[], overrides: Record<string, unknown> = {}) {
  counter += 1;
  return Project.create({
    title: `Caso ${counter}`,
    slug: `caso-${counter}`,
    services,
    client: { name: "Cliente", logo: null },
    year: 2026,
    summary: "Resumen del caso",
    challenge: "Reto",
    solution: "Solución",
    results: "Resultados",
    metrics: [{ label: "Alcance", value: "+120%" }],
    cover: asset(`cover-${counter}`),
    status: "published",
    publishedAt: new Date(Date.now() - counter * 1000),
    ...overrides,
  });
}

export { asset, createService, insertProject };
