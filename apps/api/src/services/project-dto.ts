import type { AdminProject, PublicProject, PublicProjectSummary, ServiceRef } from "@chonna/shared";
import type { Types } from "mongoose";
import type { ProjectAttrs } from "../models/project.model.js";
import type { MediaItemAttrs } from "../models/schemas/media-asset.schema.js";
import { toMediaAssetDto, toMediaItemDto } from "./media-dto.js";

/** Project with its services populated with only the fields a reference needs. */
interface PopulatedServiceRef {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  isActive: boolean;
}

type PopulatedProject = Omit<ProjectAttrs, "services" | "gallery"> & {
  _id: Types.ObjectId;
  services: PopulatedServiceRef[];
  gallery: MediaItemAttrs[];
};

const SERVICE_REF_FIELDS = "name slug isActive";

function toServiceRef(service: PopulatedServiceRef): ServiceRef {
  return { id: service._id.toString(), name: service.name, slug: service.slug };
}

function toAdminProject(project: PopulatedProject): AdminProject {
  return {
    id: project._id.toString(),
    slug: project.slug,
    title: project.title,
    services: project.services.filter(Boolean).map(toServiceRef),
    client: { name: project.client?.name ?? "", logo: toMediaAssetDto(project.client?.logo) },
    year: project.year ?? null,
    summary: project.summary ?? "",
    challenge: project.challenge ?? "",
    solution: project.solution ?? "",
    results: project.results ?? "",
    metrics: (project.metrics ?? []).map((m) => ({ label: m.label, value: m.value })),
    cover: toMediaAssetDto(project.cover),
    gallery: (project.gallery ?? []).map(toMediaItemDto),
    externalUrl: project.externalUrl ?? null,
    status: project.status,
    featured: project.featured,
    publishedAt: project.publishedAt ? project.publishedAt.toISOString() : null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

/**
 * Public card. Only called for published projects, which the publish rule guarantees to have a
 * cover, a year and a publish date. Inactive services are left out of the payload.
 */
function toPublicProjectSummary(project: PopulatedProject): PublicProjectSummary {
  const cover = toMediaAssetDto(project.cover);
  if (!cover || project.year === null || !project.publishedAt) {
    throw new Error(`Proyecto publicado incompleto: ${project._id.toString()}`);
  }
  return {
    slug: project.slug,
    title: project.title,
    services: project.services.filter((s) => s?.isActive).map(toServiceRef),
    client: { name: project.client.name, logo: toMediaAssetDto(project.client.logo) },
    year: project.year,
    summary: project.summary,
    cover,
    featured: project.featured,
    publishedAt: project.publishedAt.toISOString(),
  };
}

function toPublicProject(project: PopulatedProject): PublicProject {
  return {
    ...toPublicProjectSummary(project),
    challenge: project.challenge ?? "",
    solution: project.solution ?? "",
    results: project.results ?? "",
    metrics: (project.metrics ?? []).map((m) => ({ label: m.label, value: m.value })),
    gallery: (project.gallery ?? []).map(toMediaItemDto),
    externalUrl: project.externalUrl ?? null,
  };
}

export { toAdminProject, toPublicProjectSummary, toPublicProject, SERVICE_REF_FIELDS };
export type { PopulatedProject, PopulatedServiceRef };
