import {
  AdminAction,
  AuditModule,
  CacheTag,
  ErrorCode,
  MediaResourceType,
  ProjectStatus,
  projectTag,
  type AdminProject,
  type PaginationMeta,
} from "@chonna/shared";
import { Project, type ProjectAttrs } from "../models/project.model.js";
import type { MediaAssetAttrs } from "../models/schemas/media-asset.schema.js";
import { Service } from "../models/service.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { AppError } from "../utils/app-error.js";
import { buildMeta, escapeRegex } from "../utils/parse-list-query.js";
import { uniqueSlug } from "../utils/slugify.js";
import { recordAudit } from "./audit.service.js";
import { buildMediaAsset, releaseAssets } from "./media.service.js";
import { SERVICE_REF_FIELDS, toAdminProject, type PopulatedProject } from "./project-dto.js";
import { requestRevalidation } from "./revalidation.service.js";

/**
 * Admin side of case studies. State changes are single conditional writes (the source status is
 * part of the filter), so two concurrent publishes can never both win. The slug follows the title
 * until the first publish; after that it is frozen so shared links keep working.
 */

interface MediaRef {
  mediaId: string;
  alt?: string;
}

interface ProjectInput {
  title: string;
  services: string[];
  client: { name?: string; logo?: MediaRef | null };
  year: number | null;
  summary: string;
  challenge: string;
  solution: string;
  results: string;
  metrics: { label: string; value: string }[];
  cover: MediaRef | null;
  externalUrl: string | null;
  featured: boolean;
}

type CreateProjectInput = Pick<ProjectInput, "title"> & Partial<ProjectInput>;
type UpdateProjectInput = Partial<ProjectInput>;

interface AdminProjectListInput {
  page: number;
  limit: number;
  status?: ProjectStatus;
  service?: string;
  featured?: boolean;
  search?: string;
}

const COVER_OPTIONS = {
  field: "cover",
  allowed: [MediaResourceType.IMAGE, MediaResourceType.VIDEO],
} as const;
const LOGO_OPTIONS = { field: "client.logo", allowed: [MediaResourceType.IMAGE] } as const;

function notFound(): AppError {
  return new AppError("Ese proyecto no existe", 404, undefined, ErrorCode.RESOURCE_NOT_FOUND);
}

function invalidTransition(message: string): AppError {
  return new AppError(message, 409, undefined, ErrorCode.INVALID_STATUS_TRANSITION);
}

async function audit(action: AdminAction, actor: ActorContext, targetId: string): Promise<void> {
  await recordAudit({
    module: AuditModule.PROJECTS,
    action,
    actorId: actor.actorId,
    targetId,
    ip: actor.ip,
    userAgent: actor.userAgent,
  });
}

function revalidateProject(slugs: string[]): void {
  requestRevalidation([CacheTag.PROJECTS, ...slugs.map(projectTag)]);
}

async function loadAdminProject(id: string): Promise<AdminProject> {
  const project = await Project.findById(id)
    .populate("services", SERVICE_REF_FIELDS)
    .lean<PopulatedProject>();
  if (!project) throw notFound();
  return toAdminProject(project);
}

async function assertServicesExist(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const found = await Service.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) {
    throw new AppError("Revisa los datos enviados", 400, {
      services: "Alguno de los servicios elegidos ya no existe",
    });
  }
}

function normalizeUrl(value: string | null | undefined): string | null | undefined {
  return value === "" ? null : value;
}

async function listAdminProjects(
  input: AdminProjectListInput,
): Promise<{ items: AdminProject[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = {};
  if (input.status) filter.status = input.status;
  if (input.service) filter.services = input.service;
  if (input.featured !== undefined) filter.featured = input.featured;
  if (input.search) {
    const pattern = new RegExp(escapeRegex(input.search), "i");
    filter.$or = [{ title: pattern }, { "client.name": pattern }];
  }

  const [docs, total] = await Promise.all([
    Project.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .skip((input.page - 1) * input.limit)
      .limit(input.limit)
      .populate("services", SERVICE_REF_FIELDS)
      .lean<PopulatedProject[]>(),
    Project.countDocuments(filter),
  ]);
  return { items: docs.map(toAdminProject), meta: buildMeta(total, input) };
}

async function createProject(
  input: CreateProjectInput,
  actor: ActorContext,
): Promise<AdminProject> {
  const services = input.services ?? [];
  await assertServicesExist(services);
  const cover = input.cover
    ? await buildMediaAsset(input.cover.mediaId, input.cover.alt, COVER_OPTIONS)
    : null;
  const logo = input.client?.logo
    ? await buildMediaAsset(input.client.logo.mediaId, input.client.logo.alt, LOGO_OPTIONS)
    : null;
  const slug = await uniqueSlug(input.title, async (candidate) =>
    Boolean(await Project.exists({ slug: candidate })),
  );

  const project = await Project.create({
    title: input.title,
    slug,
    services,
    client: { name: input.client?.name ?? "", logo },
    year: input.year ?? null,
    summary: input.summary ?? "",
    challenge: input.challenge ?? "",
    solution: input.solution ?? "",
    results: input.results ?? "",
    metrics: input.metrics ?? [],
    cover,
    externalUrl: normalizeUrl(input.externalUrl) ?? null,
    featured: input.featured ?? false,
    status: ProjectStatus.DRAFT,
    publishedAt: null,
  });

  await audit(AdminAction.PROJECT_CREATED, actor, project.id);
  return loadAdminProject(project.id);
}

async function updateProject(
  id: string,
  input: UpdateProjectInput,
  actor: ActorContext,
): Promise<AdminProject> {
  const current = await Project.findById(id).lean();
  if (!current) throw notFound();

  const set: Record<string, unknown> = {};
  const released: string[] = [];

  if (input.title !== undefined) {
    set.title = input.title;
    if (!current.publishedAt) {
      set.slug = await uniqueSlug(input.title, async (candidate) =>
        Boolean(await Project.exists({ slug: candidate, _id: { $ne: current._id } })),
      );
    }
  }
  if (input.services !== undefined) {
    await assertServicesExist(input.services);
    set.services = input.services;
  }
  for (const field of [
    "year",
    "summary",
    "challenge",
    "solution",
    "results",
    "featured",
  ] as const) {
    if (input[field] !== undefined) set[field] = input[field];
  }
  if (input.metrics !== undefined) set.metrics = input.metrics;
  if (input.externalUrl !== undefined) set.externalUrl = normalizeUrl(input.externalUrl);

  if (input.cover !== undefined) {
    const cover: MediaAssetAttrs | null = input.cover
      ? await buildMediaAsset(input.cover.mediaId, input.cover.alt, COVER_OPTIONS)
      : null;
    set.cover = cover;
    if (current.cover && current.cover.publicId !== cover?.publicId) {
      released.push(current.cover.publicId);
    }
  }
  if (input.client?.name !== undefined) set["client.name"] = input.client.name;
  if (input.client?.logo !== undefined) {
    const logo = input.client.logo
      ? await buildMediaAsset(input.client.logo.mediaId, input.client.logo.alt, LOGO_OPTIONS)
      : null;
    set["client.logo"] = logo;
    if (current.client?.logo && current.client.logo.publicId !== logo?.publicId) {
      released.push(current.client.logo.publicId);
    }
  }

  // A live case must stay complete: the publish rule also guards edits while it is published.
  if (current.status === ProjectStatus.PUBLISHED) {
    const errors = await publishErrors(mergeForValidation(current, set));
    if (Object.keys(errors).length > 0) {
      throw new AppError(
        "Un proyecto publicado no puede quedar incompleto; archívalo primero si necesitas quitar estos datos",
        422,
        errors,
        ErrorCode.PROJECT_NOT_PUBLISHABLE,
      );
    }
  }

  // Conditional on the state read above: if a publish/archive landed in between, the slug rule or
  // the completeness check may no longer hold, so the edit is refused instead of applied blindly.
  const updated = await Project.findOneAndUpdate(
    { _id: id, status: current.status, publishedAt: current.publishedAt },
    { $set: set },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) {
    if (!(await Project.exists({ _id: id }))) throw notFound();
    throw new AppError(
      "El proyecto cambió mientras lo editabas; recarga e intenta de nuevo",
      409,
      undefined,
      ErrorCode.INVALID_STATUS_TRANSITION,
    );
  }

  await releaseAssets(released);
  await audit(AdminAction.PROJECT_UPDATED, actor, id);
  if (current.status === ProjectStatus.PUBLISHED) {
    revalidateProject([...new Set([current.slug, updated.slug])]);
  }
  return loadAdminProject(id);
}

/** The project as it would look after applying `set` (dot paths included), for validation only. */
function mergeForValidation(current: ProjectAttrs, set: Record<string, unknown>): ProjectAttrs {
  const merged = { ...current, ...set } as ProjectAttrs & Record<string, unknown>;
  merged.client = {
    name: "client.name" in set ? (set["client.name"] as string) : current.client?.name,
    logo:
      "client.logo" in set
        ? (set["client.logo"] as MediaAssetAttrs | null)
        : (current.client?.logo ?? null),
  };
  delete merged["client.name"];
  delete merged["client.logo"];
  return merged;
}

/** Field errors that prevent a project from being published; empty when it is complete. */
async function publishErrors(project: ProjectAttrs): Promise<Record<string, string>> {
  const errors: Record<string, string> = {};
  if (!project.title?.trim()) errors.title = "Agrega un título";
  if (project.services.length === 0) {
    errors.services = "Elige al menos un servicio";
  } else if (
    (await Service.countDocuments({ _id: { $in: project.services } })) !== project.services.length
  ) {
    errors.services = "Alguno de los servicios ya no existe; actualiza la lista";
  }
  if (!project.client?.name?.trim()) errors["client.name"] = "Agrega el nombre del cliente";
  if (project.year === null || project.year === undefined) errors.year = "Agrega el año";
  if (!project.summary?.trim()) errors.summary = "Agrega un resumen";
  if (!project.cover) errors.cover = "Agrega una portada";
  return errors;
}

async function publishProject(id: string, actor: ActorContext): Promise<AdminProject> {
  const project = await Project.findById(id).lean();
  if (!project) throw notFound();
  if (project.status === ProjectStatus.PUBLISHED) {
    throw invalidTransition("Este proyecto ya está publicado");
  }

  const errors = await publishErrors(project);
  if (Object.keys(errors).length > 0) {
    throw new AppError(
      "Al proyecto le faltan datos para publicarse",
      422,
      errors,
      ErrorCode.PROJECT_NOT_PUBLISHABLE,
    );
  }

  // Conditional on the source status: of two concurrent publishes only one matches. publishedAt is
  // set only the first time, so republishing an archived case keeps its original date.
  const published = await Project.findOneAndUpdate(
    { _id: id, status: { $in: [ProjectStatus.DRAFT, ProjectStatus.ARCHIVED] } },
    [
      {
        $set: {
          status: ProjectStatus.PUBLISHED,
          publishedAt: { $ifNull: ["$publishedAt", new Date()] },
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();
  if (!published) throw invalidTransition("Este proyecto ya está publicado");

  await audit(AdminAction.PROJECT_PUBLISHED, actor, id);
  revalidateProject([published.slug]);
  return loadAdminProject(id);
}

async function archiveProject(id: string, actor: ActorContext): Promise<AdminProject> {
  const previous = await Project.findOneAndUpdate(
    { _id: id, status: { $in: [ProjectStatus.DRAFT, ProjectStatus.PUBLISHED] } },
    { $set: { status: ProjectStatus.ARCHIVED } },
    { new: false },
  ).lean();
  if (!previous) {
    if (await Project.exists({ _id: id }))
      throw invalidTransition("Este proyecto ya está archivado");
    throw notFound();
  }

  await audit(AdminAction.PROJECT_ARCHIVED, actor, id);
  if (previous.status === ProjectStatus.PUBLISHED) revalidateProject([previous.slug]);
  return loadAdminProject(id);
}

/** Only drafts and archived projects can be deleted: a published one must be archived first. */
async function deleteProject(id: string, actor: ActorContext): Promise<void> {
  const deleted = await Project.findOneAndDelete({
    _id: id,
    status: { $in: [ProjectStatus.DRAFT, ProjectStatus.ARCHIVED] },
  }).lean();
  if (!deleted) {
    if (await Project.exists({ _id: id })) {
      throw invalidTransition("Archiva el proyecto antes de eliminarlo");
    }
    throw notFound();
  }

  const assets = [
    deleted.cover?.publicId,
    deleted.client?.logo?.publicId,
    ...(deleted.gallery ?? []).map((item) => item.asset?.publicId),
  ].filter((publicId): publicId is string => Boolean(publicId));
  await releaseAssets(assets);

  await audit(AdminAction.PROJECT_DELETED, actor, id);
  if (deleted.publishedAt) revalidateProject([deleted.slug]);
}

export {
  listAdminProjects,
  loadAdminProject,
  createProject,
  updateProject,
  publishProject,
  archiveProject,
  deleteProject,
  revalidateProject,
  notFound as projectNotFound,
};
export type { CreateProjectInput, UpdateProjectInput, AdminProjectListInput, MediaRef };
