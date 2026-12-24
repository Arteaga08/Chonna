import { Schema, model, type HydratedDocument, type Model, type Types } from "mongoose";
import { MEDIA_LIMITS, ProjectStatus } from "@chonna/shared";
import {
  mediaAssetSchema,
  mediaItemSchema,
  type MediaAssetAttrs,
  type MediaItemAttrs,
} from "./schemas/media-asset.schema.js";

/**
 * Case study (one flexible model for every service). Drafts may be incomplete; the publish rule in
 * project.service decides what a published case needs. Only `published` reaches the public site.
 */

const PROJECT_TEXT_MAX_LENGTH = 4000;

interface ProjectMetricAttrs {
  label: string;
  value: string;
}

interface ProjectAttrs {
  title: string;
  slug: string;
  services: Types.ObjectId[];
  client: { name: string; logo: MediaAssetAttrs | null };
  year: number | null;
  summary: string;
  challenge: string;
  solution: string;
  results: string;
  metrics: ProjectMetricAttrs[];
  cover: MediaAssetAttrs | null;
  gallery: Types.DocumentArray<MediaItemAttrs>;
  externalUrl: string | null;
  status: ProjectStatus;
  featured: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

type ProjectDocument = HydratedDocument<ProjectAttrs>;
type ProjectModel = Model<ProjectAttrs>;

const metricSchema = new Schema<ProjectMetricAttrs>(
  {
    label: { type: String, required: true, maxlength: 60 },
    value: { type: String, required: true, maxlength: 30 },
  },
  { _id: false },
);

const projectSchema = new Schema<ProjectAttrs, ProjectModel>(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true },
    services: [{ type: Schema.Types.ObjectId, ref: "Service" }],
    client: {
      name: { type: String, default: "", maxlength: 120 },
      logo: { type: mediaAssetSchema, default: null },
    },
    year: { type: Number, default: null, min: 1990, max: 2100 },
    summary: { type: String, default: "", maxlength: 300 },
    challenge: { type: String, default: "", maxlength: PROJECT_TEXT_MAX_LENGTH },
    solution: { type: String, default: "", maxlength: PROJECT_TEXT_MAX_LENGTH },
    results: { type: String, default: "", maxlength: PROJECT_TEXT_MAX_LENGTH },
    metrics: {
      type: [metricSchema],
      default: [],
      validate: {
        validator: (value: unknown[]) => value.length <= MEDIA_LIMITS.metricsMaxItems,
        message: `Máximo ${MEDIA_LIMITS.metricsMaxItems} métricas`,
      },
    },
    cover: { type: mediaAssetSchema, default: null },
    gallery: { type: [mediaItemSchema], default: [] },
    externalUrl: { type: String, default: null },
    status: {
      type: String,
      enum: Object.values(ProjectStatus),
      required: true,
      default: ProjectStatus.DRAFT,
    },
    featured: { type: Boolean, required: true, default: false },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

projectSchema.index({ slug: 1 }, { unique: true });
projectSchema.index({ status: 1, services: 1, publishedAt: -1 });
projectSchema.index({ featured: 1, status: 1 });

const Project = model<ProjectAttrs, ProjectModel>("Project", projectSchema);

export { Project, PROJECT_TEXT_MAX_LENGTH };
export type { ProjectAttrs, ProjectDocument, ProjectMetricAttrs };
