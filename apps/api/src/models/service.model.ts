import { Schema, model, type HydratedDocument, type Model } from "mongoose";
import { mediaAssetSchema, type MediaAssetAttrs } from "./schemas/media-asset.schema.js";

/** Agency service (Marketing, UGC, Branding…). Editable from the panel; the first five are seeded. */

interface ServiceAttrs {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  coverImage: MediaAssetAttrs | null;
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

type ServiceDocument = HydratedDocument<ServiceAttrs>;
type ServiceModel = Model<ServiceAttrs>;

const serviceSchema = new Schema<ServiceAttrs, ServiceModel>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true },
    tagline: { type: String, default: "", maxlength: 160 },
    description: { type: String, default: "", maxlength: 2000 },
    coverImage: { type: mediaAssetSchema, default: null },
    order: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

serviceSchema.index({ slug: 1 }, { unique: true });
serviceSchema.index({ isActive: 1, order: 1 });

const Service = model<ServiceAttrs, ServiceModel>("Service", serviceSchema);

export { Service };
export type { ServiceAttrs, ServiceDocument };
