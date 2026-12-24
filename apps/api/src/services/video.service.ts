import { randomUUID } from "node:crypto";
import {
  AdminAction,
  AuditModule,
  ErrorCode,
  MEDIA_LIMITS,
  type MediaRecord,
  type VideoUploadSignature,
} from "@chonna/shared";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { Media } from "../models/media.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { AppError } from "../utils/app-error.js";
import { escapeRegex } from "../utils/parse-list-query.js";
import { recordAudit } from "./audit.service.js";
import { toMediaRecord } from "./media.service.js";
import type { MediaProvider, ProviderAsset } from "./media-provider.js";
import { requireProvider } from "./upload.service.js";

/**
 * Videos go straight from the browser to the provider with a server signature (folder, public id
 * and formats fixed here), and are registered only AFTER verifying the real resource against the
 * provider's admin API: what the browser claims proves nothing. A video that breaks a limit is
 * deleted at the provider (best-effort) and never registered.
 */

const VIDEO_FOLDER = `${env.cloudinaryFolder}/projects/videos`;
const ALLOWED_FORMATS = MEDIA_LIMITS.videoAllowedFormats.join(",");
const UUID_V4 = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const VIDEO_PUBLIC_ID = new RegExp(`^${escapeRegex(VIDEO_FOLDER)}/${UUID_V4}$`);

function verificationFailed(message: string): AppError {
  return new AppError(message, 422, undefined, ErrorCode.MEDIA_VERIFICATION_FAILED);
}

function createVideoSignature(): VideoUploadSignature {
  const provider = requireProvider();
  const publicId = `${VIDEO_FOLDER}/${randomUUID()}`;
  const signed = provider.signVideoUpload({ publicId, allowedFormats: ALLOWED_FORMATS });
  return {
    ...signed,
    publicId,
    overwrite: false,
    allowedFormats: ALLOWED_FORMATS,
    maxBytes: MEDIA_LIMITS.videoMaxBytes,
    maxDurationSeconds: MEDIA_LIMITS.videoMaxDurationSeconds,
  };
}

/** Returns the reason the resource breaks a limit, or null when it is acceptable. */
function limitViolation(resource: ProviderAsset, publicId: string): string | null {
  if (resource.resourceType !== "video" || resource.publicId !== publicId) {
    return "El archivo subido no es el video esperado; súbelo de nuevo";
  }
  if (!(MEDIA_LIMITS.videoAllowedFormats as readonly string[]).includes(resource.format)) {
    return "El video debe ser MP4, MOV o WEBM";
  }
  if (resource.bytes > MEDIA_LIMITS.videoMaxBytes) {
    return "El video pesa demasiado (máximo 100 MB)";
  }
  if (resource.duration === null) {
    return "No pudimos leer la duración del video; prueba con otro archivo";
  }
  if (resource.duration > MEDIA_LIMITS.videoMaxDurationSeconds) {
    return "El video dura demasiado (máximo 3 minutos)";
  }
  return null;
}

async function destroyRejected(provider: MediaProvider, publicId: string): Promise<void> {
  try {
    await provider.destroy(publicId, "video");
  } catch (error) {
    logger.warn({ err: error, publicId }, "No se pudo borrar un video rechazado (huérfano)");
  }
}

async function registerVideo(publicId: string, actor: ActorContext): Promise<MediaRecord> {
  // Shape first: a foreign folder or path never reaches the provider.
  if (!VIDEO_PUBLIC_ID.test(publicId)) {
    throw verificationFailed("Ese video no proviene de una subida autorizada");
  }
  const provider = requireProvider();

  if (await Media.exists({ publicId })) {
    throw new AppError(
      "Ese video ya está registrado",
      409,
      undefined,
      ErrorCode.MEDIA_ALREADY_REGISTERED,
    );
  }

  const resource = await provider.getVideoResource(publicId);
  if (!resource) {
    throw verificationFailed("No encontramos el video; súbelo de nuevo");
  }

  const violation = limitViolation(resource, publicId);
  if (violation) {
    await destroyRejected(provider, publicId);
    throw verificationFailed(violation);
  }

  let media;
  try {
    media = await Media.create({ ...resource, createdBy: actor.actorId });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new AppError(
        "Ese video ya está registrado",
        409,
        undefined,
        ErrorCode.MEDIA_ALREADY_REGISTERED,
      );
    }
    throw error;
  }

  await recordAudit({
    module: AuditModule.MEDIA,
    action: AdminAction.MEDIA_UPLOADED,
    actorId: actor.actorId,
    targetId: media._id,
    ip: actor.ip,
    userAgent: actor.userAgent,
    metadata: { resourceType: "video" },
  });

  return toMediaRecord(media.toObject());
}

export { createVideoSignature, registerVideo, VIDEO_FOLDER };
