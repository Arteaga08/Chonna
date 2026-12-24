import sharp from "sharp";
import {
  AdminAction,
  AuditModule,
  ErrorCode,
  MEDIA_LIMITS,
  type ImageFolder,
  type MediaRecord,
} from "@chonna/shared";
import { logger } from "../config/logger.js";
import { Media } from "../models/media.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { AppError } from "../utils/app-error.js";
import { detectImageMime } from "../utils/image-signature.js";
import { recordAudit } from "./audit.service.js";
import { toMediaRecord } from "./media.service.js";
import { resolveMediaProvider, type MediaProvider } from "./media-provider.js";

/**
 * Single image pipeline: magic bytes -> sharp -> provider -> registry. sharp drops EXIF/ICC/XMP by
 * default (`withMetadata()` is never called); `.rotate()` runs first so the photo keeps its
 * orientation once the EXIF tag is gone. The input-pixel ceiling stops decompression bombs.
 */

const WEBP_QUALITY = 82;
const MAX_INPUT_PIXELS = 40_000_000;

function notConfigured(): AppError {
  return new AppError(
    "El servicio de medios no está configurado",
    503,
    undefined,
    ErrorCode.MEDIA_NOT_CONFIGURED,
  );
}

function requireProvider(): MediaProvider {
  const provider = resolveMediaProvider();
  if (!provider) throw notConfigured();
  return provider;
}

async function processImage(buffer: Buffer): Promise<Buffer> {
  if (!detectImageMime(buffer)) {
    throw new AppError(
      "Ese archivo no es una imagen válida. Usa JPG, PNG o WEBP.",
      400,
      undefined,
      ErrorCode.MEDIA_INVALID_FILE,
    );
  }
  try {
    return await sharp(buffer, { failOn: "error", limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: MEDIA_LIMITS.imageMaxDimension,
        height: MEDIA_LIMITS.imageMaxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    throw new AppError(
      "No pudimos procesar la imagen, prueba con otro archivo",
      400,
      undefined,
      ErrorCode.MEDIA_INVALID_FILE,
    );
  }
}

async function uploadImage(
  input: { buffer: Buffer; folder: ImageFolder },
  actor: ActorContext,
): Promise<MediaRecord> {
  const provider = requireProvider();
  const processed = await processImage(input.buffer);
  const asset = await provider.uploadImage({ buffer: processed, folder: input.folder });

  let media;
  try {
    media = await Media.create({ ...asset, createdBy: actor.actorId });
  } catch (error) {
    // Without a registry entry nobody can reference the file: remove it instead of leaking it.
    await provider.destroy(asset.publicId, "image").catch((destroyError: unknown) => {
      logger.warn(
        { err: destroyError, publicId: asset.publicId },
        "Imagen huérfana en el proveedor",
      );
    });
    throw error;
  }

  await recordAudit({
    module: AuditModule.MEDIA,
    action: AdminAction.MEDIA_UPLOADED,
    actorId: actor.actorId,
    targetId: media._id,
    ip: actor.ip,
    userAgent: actor.userAgent,
    metadata: { resourceType: "image", folder: input.folder },
  });

  return toMediaRecord(media.toObject());
}

export { uploadImage, requireProvider };
