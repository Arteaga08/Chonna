import type { MediaAsset, MediaItem } from "@chonna/shared";
import type { MediaAssetAttrs, MediaItemAttrs } from "../models/schemas/media-asset.schema.js";

/** Embedded asset → API shape, field by field (no Mongoose internals leak). */
function toMediaAssetDto(asset: MediaAssetAttrs | null | undefined): MediaAsset | null {
  if (!asset) return null;
  return {
    publicId: asset.publicId,
    resourceType: asset.resourceType,
    url: asset.url,
    width: asset.width,
    height: asset.height,
    format: asset.format,
    bytes: asset.bytes,
    duration: asset.duration ?? null,
    alt: asset.alt ?? "",
  };
}

function toMediaItemDto(item: MediaItemAttrs): MediaItem {
  return {
    id: item._id.toString(),
    type: item.type,
    asset: toMediaAssetDto(item.asset),
    url: item.url ?? null,
    label: item.label ?? null,
  };
}

export { toMediaAssetDto, toMediaItemDto };
