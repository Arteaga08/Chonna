import {
  AdminAction,
  AuditModule,
  ErrorCode,
  MediaResourceType,
  type MediaRecord,
} from "@chonna/shared";
import { logger } from "../config/logger.js";
import { Media, type MediaAttrs } from "../models/media.model.js";
import { Project } from "../models/project.model.js";
import type { MediaAssetAttrs } from "../models/schemas/media-asset.schema.js";
import { Service } from "../models/service.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { AppError } from "../utils/app-error.js";
import { recordAudit } from "./audit.service.js";
import { resolveMediaProvider, type ProviderResourceType } from "./media-provider.js";

/**
 * Registry-side media logic shared by services, projects and the media endpoints. Orphan policy
 * (agreed for M3): an asset that stops being referenced is deleted at the provider best-effort,
 * AFTER the database write; a failed delete only logs a warning with the publicId.
 */

interface BuildAssetOptions {
  /** Request field the media id came from, for the field error (e.g. "cover"). */
  field: string;
  allowed: readonly MediaResourceType[];
}

/**
 * Copies a registered media entry into an embedded asset. Unknown ids and wrong types are client
 * errors on that field; images must carry an alternative text (a11y).
 */
async function buildMediaAsset(
  mediaId: string,
  alt: string | undefined,
  options: BuildAssetOptions,
): Promise<MediaAssetAttrs> {
  const media = await Media.findById(mediaId).lean();
  if (!media) {
    throw new AppError("Revisa los datos enviados", 400, {
      [`${options.field}.mediaId`]: "Ese archivo ya no existe, vuelve a subirlo",
    });
  }
  if (!options.allowed.includes(media.resourceType)) {
    throw new AppError("Revisa los datos enviados", 400, {
      [`${options.field}.mediaId`]:
        options.allowed.length === 1 && options.allowed[0] === MediaResourceType.IMAGE
          ? "Aquí solo se puede usar una imagen"
          : "Ese tipo de archivo no se puede usar aquí",
    });
  }
  const cleanAlt = (alt ?? "").trim();
  if (media.resourceType === MediaResourceType.IMAGE && cleanAlt.length === 0) {
    throw new AppError("Revisa los datos enviados", 400, {
      [`${options.field}.alt`]: "Describe la imagen en el texto alternativo",
    });
  }
  return {
    publicId: media.publicId,
    resourceType: media.resourceType,
    url: media.url,
    width: media.width,
    height: media.height,
    format: media.format,
    bytes: media.bytes,
    duration: media.duration ?? null,
    alt: cleanAlt,
  };
}

/** True when any service or project still embeds this asset. */
async function isPublicIdReferenced(publicId: string): Promise<boolean> {
  const [service, project] = await Promise.all([
    Service.exists({ "coverImage.publicId": publicId }),
    Project.exists({
      $or: [
        { "cover.publicId": publicId },
        { "client.logo.publicId": publicId },
        { "gallery.asset.publicId": publicId },
      ],
    }),
  ]);
  return Boolean(service || project);
}

async function destroyAtProviderBestEffort(
  publicId: string,
  resourceType: ProviderResourceType,
): Promise<void> {
  try {
    const provider = resolveMediaProvider();
    if (!provider) {
      logger.warn({ publicId }, "Medio sin borrar en el proveedor: no está configurado (huérfano)");
      return;
    }
    await provider.destroy(publicId, resourceType);
  } catch (error) {
    logger.warn({ err: error, publicId }, "No se pudo borrar el medio en el proveedor (huérfano)");
  }
}

/**
 * Called after an owner dropped some assets (replaced, removed or owner deleted). Each asset no
 * longer referenced anywhere leaves the registry and the provider. Never throws.
 */
async function releaseAssets(publicIds: readonly string[]): Promise<void> {
  for (const publicId of new Set(publicIds)) {
    try {
      if (await isPublicIdReferenced(publicId)) continue;
      const media = await Media.findOneAndDelete({ publicId }).lean();
      if (media) await destroyAtProviderBestEffort(publicId, media.resourceType);
    } catch (error) {
      logger.warn({ err: error, publicId }, "No se pudo liberar el medio (huérfano)");
    }
  }
}

function toMediaRecord(media: MediaAttrs & { _id: { toString(): string } }): MediaRecord {
  return {
    id: media._id.toString(),
    publicId: media.publicId,
    resourceType: media.resourceType,
    url: media.url,
    width: media.width,
    height: media.height,
    format: media.format,
    bytes: media.bytes,
    duration: media.duration ?? null,
    createdAt: media.createdAt.toISOString(),
  };
}

/** DELETE /admin/media/:id — refused while any service or project uses the asset. */
async function deleteMedia(id: string, actor: ActorContext): Promise<void> {
  const media = await Media.findById(id).lean();
  if (!media) {
    throw new AppError("Ese archivo no existe", 404, undefined, ErrorCode.RESOURCE_NOT_FOUND);
  }
  if (await isPublicIdReferenced(media.publicId)) {
    throw new AppError(
      "Ese archivo está en uso en un servicio o proyecto; quítalo de ahí primero",
      409,
      undefined,
      ErrorCode.MEDIA_IN_USE,
    );
  }
  await Media.deleteOne({ _id: media._id });
  await destroyAtProviderBestEffort(media.publicId, media.resourceType);
  await recordAudit({
    module: AuditModule.MEDIA,
    action: AdminAction.MEDIA_DELETED,
    actorId: actor.actorId,
    targetId: media._id,
    ip: actor.ip,
    userAgent: actor.userAgent,
    metadata: { resourceType: media.resourceType },
  });
}

export { buildMediaAsset, isPublicIdReferenced, releaseAssets, deleteMedia, toMediaRecord };
export type { BuildAssetOptions };
