import { Schema, model, type HydratedDocument, type Model, type Types } from "mongoose";
import { LeadStatus } from "@chonna/shared";

/**
 * Prospect from the public contact form. No raw IP is stored. `statusHistory` is capped (the
 * service pushes with `$slice`) and records who made each change.
 */

const LEAD_STATUS_HISTORY_MAX = 50;

interface LeadStatusChangeAttrs {
  from: LeadStatus;
  to: LeadStatus;
  changedAt: Date;
  actorId: Types.ObjectId | null;
}

interface LeadAttrs {
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  service: Types.ObjectId | null;
  message: string;
  status: LeadStatus;
  statusHistory: LeadStatusChangeAttrs[];
  privacyAcceptedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

type LeadDocument = HydratedDocument<LeadAttrs>;
type LeadModel = Model<LeadAttrs>;

const statusChangeSchema = new Schema<LeadStatusChangeAttrs>(
  {
    from: { type: String, enum: Object.values(LeadStatus), required: true },
    to: { type: String, enum: Object.values(LeadStatus), required: true },
    changedAt: { type: Date, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false },
);

const leadSchema = new Schema<LeadAttrs, LeadModel>(
  {
    name: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, maxlength: 254 },
    phone: { type: String, default: null, maxlength: 30 },
    company: { type: String, default: null, maxlength: 120 },
    service: { type: Schema.Types.ObjectId, ref: "Service", default: null },
    message: { type: String, required: true, maxlength: 2000 },
    status: {
      type: String,
      enum: Object.values(LeadStatus),
      required: true,
      default: LeadStatus.NEW,
    },
    statusHistory: { type: [statusChangeSchema], default: [] },
    privacyAcceptedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

leadSchema.index({ status: 1, createdAt: -1 });
leadSchema.index({ service: 1, createdAt: -1 });
leadSchema.index({ createdAt: -1 });

const Lead = model<LeadAttrs, LeadModel>("Lead", leadSchema);

export { Lead, LEAD_STATUS_HISTORY_MAX };
export type { LeadAttrs, LeadDocument, LeadStatusChangeAttrs };
