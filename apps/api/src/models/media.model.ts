import { Schema, model, type HydratedDocument, type Model, type Types } from "mongoose";
import { MediaResourceType } from "@chonna/shared";

/**
 * Registry of every asset the server uploaded (images) or verified against the provider (videos).
 * Services and projects reference an entry by id; the server copies its data into the embedded
 * `MediaAsset`, so a client can never inject an arbitrary URL.
 */

interface MediaAttrs {
  publicId: string;
  resourceType: MediaResourceType;
  url: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  duration: number | null;
  createdBy?: Types.ObjectId;
  createdAt: Date;
}

type MediaDocument = HydratedDocument<MediaAttrs>;
type MediaModel = Model<MediaAttrs>;

const mediaSchema = new Schema<MediaAttrs, MediaModel>(
  {
    publicId: { type: String, required: true, unique: true },
    resourceType: { type: String, enum: Object.values(MediaResourceType), required: true },
    url: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    format: { type: String, required: true },
    bytes: { type: Number, required: true },
    duration: { type: Number, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const Media = model<MediaAttrs, MediaModel>("Media", mediaSchema);

export { Media };
export type { MediaAttrs, MediaDocument };
