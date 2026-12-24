import { Schema, model, type Model } from "mongoose";

/**
 * Settings singleton (`_id: "global"`), edited by section (BACKEND_ARCHITECTURE "Documento
 * singleton"): each section has its own write endpoint and audit entry. Sections grow additively.
 */

const SETTINGS_ID = "global";

interface ContactSettingsAttrs {
  whatsapp?: string | null;
  email?: string | null;
  instagram?: string | null;
  tiktok?: string | null;
  facebook?: string | null;
  linkedin?: string | null;
}

interface SettingsAttrs {
  _id: string;
  contact?: ContactSettingsAttrs;
  updatedAt?: Date;
}

type SettingsModel = Model<SettingsAttrs>;

const contactSchema = new Schema<ContactSettingsAttrs>(
  {
    whatsapp: { type: String, default: null },
    email: { type: String, default: null },
    instagram: { type: String, default: null },
    tiktok: { type: String, default: null },
    facebook: { type: String, default: null },
    linkedin: { type: String, default: null },
  },
  { _id: false },
);

const settingsSchema = new Schema<SettingsAttrs, SettingsModel>(
  {
    _id: { type: String, required: true },
    contact: { type: contactSchema, default: () => ({}) },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

const Settings = model<SettingsAttrs, SettingsModel>("Settings", settingsSchema);

export { Settings, SETTINGS_ID };
export type { SettingsAttrs, ContactSettingsAttrs };
