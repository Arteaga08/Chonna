import {
  AdminAction,
  AuditModule,
  CacheTag,
  ErrorCode,
  MediaResourceType,
  type AdminService,
  type PaginationMeta,
} from "@chonna/shared";
import { Lead } from "../models/lead.model.js";
import { Project } from "../models/project.model.js";
import type { MediaAssetAttrs } from "../models/schemas/media-asset.schema.js";
import { Service } from "../models/service.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { AppError } from "../utils/app-error.js";
import { buildMeta } from "../utils/parse-list-query.js";
import { uniqueSlug } from "../utils/slugify.js";
import { recordAudit } from "./audit.service.js";
import { buildMediaAsset, releaseAssets } from "./media.service.js";
import { requestRevalidation } from "./revalidation.service.js";
import { toAdminService } from "./service-dto.js";

/**
 * Admin side of services. The slug is derived from the name once, at creation, and never changes
 * (public URLs stay stable when a service is renamed). Every write revalidates services AND
 * projects, because project pages show service names.
 */

interface ImageRef {
  mediaId: string;
  alt?: string;
}

interface CreateServiceInput {
  name: string;
  tagline: string;
  description: string;
  coverImage: ImageRef | null;
  isActive: boolean;
}

type UpdateServiceInput = Partial<CreateServiceInput>;

const COVER_OPTIONS = { field: "coverImage", allowed: [MediaResourceType.IMAGE] } as const;
const REVALIDATE_TAGS = [CacheTag.SERVICES, CacheTag.PROJECTS];

function notFound(): AppError {
  return new AppError("Ese servicio no existe", 404, undefined, ErrorCode.RESOURCE_NOT_FOUND);
}

async function audit(action: AdminAction, actor: ActorContext, targetId: string): Promise<void> {
  await recordAudit({
    module: AuditModule.SERVICES,
    action,
    actorId: actor.actorId,
    targetId,
    ip: actor.ip,
    userAgent: actor.userAgent,
  });
}

async function listAdminServices(input: {
  page: number;
  limit: number;
}): Promise<{ items: AdminService[]; meta: PaginationMeta }> {
  const [docs, total] = await Promise.all([
    Service.find()
      .sort({ order: 1, _id: 1 })
      .skip((input.page - 1) * input.limit)
      .limit(input.limit)
      .lean(),
    Service.countDocuments(),
  ]);
  return { items: docs.map(toAdminService), meta: buildMeta(total, input) };
}

async function getAdminService(id: string): Promise<AdminService> {
  const service = await Service.findById(id).lean();
  if (!service) throw notFound();
  return toAdminService(service);
}

async function createService(
  input: CreateServiceInput,
  actor: ActorContext,
): Promise<AdminService> {
  const coverImage = input.coverImage
    ? await buildMediaAsset(input.coverImage.mediaId, input.coverImage.alt, COVER_OPTIONS)
    : null;
  const slug = await uniqueSlug(input.name, async (candidate) =>
    Boolean(await Service.exists({ slug: candidate })),
  );
  const last = await Service.findOne().sort({ order: -1 }).select("order").lean();

  const service = await Service.create({
    name: input.name,
    slug,
    tagline: input.tagline,
    description: input.description,
    coverImage,
    isActive: input.isActive,
    order: last ? last.order + 1 : 0,
  });

  await audit(AdminAction.SERVICE_CREATED, actor, service.id);
  requestRevalidation(REVALIDATE_TAGS);
  return toAdminService(service.toObject());
}

async function updateService(
  id: string,
  input: UpdateServiceInput,
  actor: ActorContext,
): Promise<AdminService> {
  const current = await Service.findById(id).lean();
  if (!current) throw notFound();

  const set: Record<string, unknown> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.tagline !== undefined) set.tagline = input.tagline;
  if (input.description !== undefined) set.description = input.description;
  if (input.isActive !== undefined) set.isActive = input.isActive;

  let newCover: MediaAssetAttrs | null | undefined;
  if (input.coverImage !== undefined) {
    newCover = input.coverImage
      ? await buildMediaAsset(input.coverImage.mediaId, input.coverImage.alt, COVER_OPTIONS)
      : null;
    set.coverImage = newCover;
  }

  const updated = await Service.findByIdAndUpdate(
    id,
    { $set: set },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) throw notFound();

  const replaced = current.coverImage?.publicId;
  if (newCover !== undefined && replaced && replaced !== newCover?.publicId) {
    await releaseAssets([replaced]);
  }

  await audit(AdminAction.SERVICE_UPDATED, actor, id);
  requestRevalidation(REVALIDATE_TAGS);
  return toAdminService(updated);
}

/** Refused while a project or lead references the service: deactivate it instead. */
async function deleteService(id: string, actor: ActorContext): Promise<void> {
  const service = await Service.findById(id).lean();
  if (!service) throw notFound();

  const [usedByProject, usedByLead] = await Promise.all([
    Project.exists({ services: service._id }),
    Lead.exists({ service: service._id }),
  ]);
  if (usedByProject || usedByLead) {
    throw new AppError(
      "Este servicio está en uso en proyectos o mensajes de contacto; desactívalo para ocultarlo",
      409,
      undefined,
      ErrorCode.SERVICE_IN_USE,
    );
  }

  await Service.deleteOne({ _id: service._id });
  if (service.coverImage) await releaseAssets([service.coverImage.publicId]);
  await audit(AdminAction.SERVICE_DELETED, actor, id);
  requestRevalidation(REVALIDATE_TAGS);
}

/** The list must be an exact permutation of every service id; anything else is a stale view. */
async function reorderServices(ids: string[], actor: ActorContext): Promise<AdminService[]> {
  const existing = await Service.find().select("_id").lean();
  const existingIds = new Set(existing.map((s) => s._id.toString()));
  const isPermutation = ids.length === existingIds.size && ids.every((id) => existingIds.has(id));
  if (!isPermutation) {
    throw new AppError(
      "La lista de servicios cambió mientras ordenabas; recarga e intenta de nuevo",
      409,
      undefined,
      ErrorCode.ORDER_MISMATCH,
    );
  }

  await Service.bulkWrite(
    ids.map((id, index) => ({
      updateOne: { filter: { _id: id }, update: { $set: { order: index } } },
    })),
  );

  await recordAudit({
    module: AuditModule.SERVICES,
    action: AdminAction.SERVICES_REORDERED,
    actorId: actor.actorId,
    ip: actor.ip,
    userAgent: actor.userAgent,
  });
  requestRevalidation(REVALIDATE_TAGS);

  const docs = await Service.find().sort({ order: 1, _id: 1 }).lean();
  return docs.map(toAdminService);
}

export {
  listAdminServices,
  getAdminService,
  createService,
  updateService,
  deleteService,
  reorderServices,
};
export type { CreateServiceInput, UpdateServiceInput, ImageRef };
