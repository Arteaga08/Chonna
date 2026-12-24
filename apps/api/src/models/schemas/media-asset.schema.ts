import { Schema, type Types } from "mongoose";
import { MediaItemType, MediaResourceType } from "@chonna/shared";

/**
 * Embedded copy of a registered `Media` (spec "MediaAsset"). It is always built on the server from
 * the registry, never from client-sent URLs.
 */

interface MediaAssetAttrs {
  publicId: string;
  resourceType: MediaResourceType;
  url: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  duration: number | null;
  alt: string;
}

interface MediaItemAttrs {
  _id: Types.ObjectId;
  type: MediaItemType;
  asset: MediaAssetAttrs | null;
  url: string | null;
  label: string | null;
}

const ALT_MAX_LENGTH = 200;

const mediaAssetSchema = new Schema<MediaAssetAttrs>(
  {
    publicId: { type: String, required: true },
    resourceType: { type: String, enum: Object.values(MediaResourceType), required: true },
    url: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    format: { type: String, required: true },
    bytes: { type: Number, required: true },
    duration: { type: Number, default: null },
    alt: { type: String, default: "", maxlength: ALT_MAX_LENGTH },
  },
  { _id: false },
);

const mediaItemSchema = new Schema<MediaItemAttrs>({
  type: { type: String, enum: Object.values(MediaItemType), required: true },
  asset: { type: mediaAssetSchema, default: null },
  url: { type: String, default: null },
  label: { type: String, default: null },
});

export { mediaAssetSchema, mediaItemSchema, ALT_MAX_LENGTH };
export type { MediaAssetAttrs, MediaItemAttrs };
