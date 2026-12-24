import { Types } from "mongoose";
import {
  AdminAction,
  AuditModule,
  ErrorCode,
  MEDIA_LIMITS,
  MediaItemType,
  MediaResourceType,
  ProjectStatus,
  type AdminProject,
} from "@chonna/shared";
import { Project } from "../models/project.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { AppError } from "../utils/app-error.js";
import { recordAudit } from "./audit.service.js";
import { buildMediaAsset, releaseAssets } from "./media.service.js";
import { loadAdminProject, projectNotFound, revalidateProject } from "./project.service.js";

/**
 * Project gallery: bounded (30 items) and ordered. Every write is a single conditional update, so
 * the cap and the order can never be broken by two concurrent requests.
 */

type GalleryItemInput =
  | { type: typeof MediaItemType.IMAGE | typeof MediaItemType.VIDEO; mediaId: string; alt?: string }
  | { type: typeof MediaItemType.LINK; url: string; label?: string };

async function audit(action: AdminAction, actor: ActorContext, projectId: string): Promise<void> {
  await recordAudit({
    module: AuditModule.PROJECTS,
    action,
    actorId: actor.actorId,
    targetId: projectId,
    ip: actor.ip,
    userAgent: actor.userAgent,
  });
}

/** Revalidates the public pages only when the project is live. */
function revalidateIfPublished(project: { status: ProjectStatus; slug: string } | null): void {
  if (project?.status === ProjectStatus.PUBLISHED) revalidateProject([project.slug]);
}

async function buildItem(input: GalleryItemInput) {
  if (input.type === MediaItemType.LINK) {
    return {
      _id: new Types.ObjectId(),
      type: MediaItemType.LINK,
      asset: null,
      url: input.url,
      label: input.label?.trim() ? input.label.trim() : null,
    };
  }
  const resourceType =
    input.type === MediaItemType.IMAGE ? MediaResourceType.IMAGE : MediaResourceType.VIDEO;
  const asset = await buildMediaAsset(input.mediaId, input.alt, {
    field: "asset",
    allowed: [resourceType],
  });
  return { _id: new Types.ObjectId(), type: input.type, asset, url: null, label: null };
}

async function addGalleryItem(
  projectId: string,
  input: GalleryItemInput,
  actor: ActorContext,
): Promise<AdminProject> {
  const item = await buildItem(input);
  const lastIndex = `gallery.${MEDIA_LIMITS.galleryMaxItems - 1}`;
  const updated = await Project.findOneAndUpdate(
    { _id: projectId, [lastIndex]: { $exists: false } },
    { $push: { gallery: item } },
    { new: true },
  ).lean();
  if (!updated) {
    if (!(await Project.exists({ _id: projectId }))) throw projectNotFound();
    throw new AppError(
      `La galería ya tiene el máximo de ${MEDIA_LIMITS.galleryMaxItems} elementos`,
      409,
      undefined,
      ErrorCode.GALLERY_FULL,
    );
  }

  await audit(AdminAction.PROJECT_GALLERY_UPDATED, actor, projectId);
  revalidateIfPublished(updated);
  return loadAdminProject(projectId);
}

async function removeGalleryItem(
  projectId: string,
  itemId: string,
  actor: ActorContext,
): Promise<AdminProject> {
  const previous = await Project.findOneAndUpdate(
    { _id: projectId, "gallery._id": itemId },
    { $pull: { gallery: { _id: itemId } } },
    { new: false },
  ).lean();
  if (!previous) {
    if (!(await Project.exists({ _id: projectId }))) throw projectNotFound();
    throw new AppError(
      "Ese elemento ya no está en la galería",
      404,
      undefined,
      ErrorCode.RESOURCE_NOT_FOUND,
    );
  }

  const removed = previous.gallery.find((item) => item._id.toString() === itemId);
  if (removed?.asset) await releaseAssets([removed.asset.publicId]);

  await audit(AdminAction.PROJECT_GALLERY_UPDATED, actor, projectId);
  revalidateIfPublished(previous);
  return loadAdminProject(projectId);
}

/**
 * Applies a new order only if `ids` is an exact permutation of the current items: the size and
 * membership checks live in the same filter as the write, and the array is rebuilt server-side.
 */
async function reorderGallery(
  projectId: string,
  ids: string[],
  actor: ActorContext,
): Promise<AdminProject> {
  const objectIds = ids.map((id) => new Types.ObjectId(id));
  const updated = await Project.findOneAndUpdate(
    { _id: projectId, gallery: { $size: ids.length }, "gallery._id": { $all: objectIds } },
    [
      {
        $set: {
          gallery: {
            $map: {
              input: objectIds,
              as: "itemId",
              in: {
                $arrayElemAt: [
                  { $filter: { input: "$gallery", cond: { $eq: ["$$this._id", "$$itemId"] } } },
                  0,
                ],
              },
            },
          },
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();
  if (!updated) {
    if (!(await Project.exists({ _id: projectId }))) throw projectNotFound();
    throw new AppError(
      "La galería cambió mientras ordenabas; recarga e intenta de nuevo",
      409,
      undefined,
      ErrorCode.ORDER_MISMATCH,
    );
  }

  await audit(AdminAction.PROJECT_GALLERY_REORDERED, actor, projectId);
  revalidateIfPublished(updated);
  return loadAdminProject(projectId);
}

export { addGalleryItem, removeGalleryItem, reorderGallery };
export type { GalleryItemInput };
