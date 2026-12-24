import {
  AdminAction,
  AuditModule,
  CacheTag,
  type AdminSettings,
  type ContactSettings,
  type PublicSettings,
} from "@chonna/shared";
import { Settings, SETTINGS_ID, type ContactSettingsAttrs } from "../models/settings.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { recordAudit } from "./audit.service.js";
import { requestRevalidation } from "./revalidation.service.js";

const CONTACT_FIELDS = [
  "whatsapp",
  "email",
  "instagram",
  "tiktok",
  "facebook",
  "linkedin",
] as const satisfies readonly (keyof ContactSettings)[];

type ContactUpdate = Partial<Record<keyof ContactSettings, string | null>>;

function toContactSettings(raw: ContactSettingsAttrs | undefined): ContactSettings {
  const contact = {} as ContactSettings;
  for (const field of CONTACT_FIELDS) contact[field] = raw?.[field] ?? null;
  return contact;
}

/** A read never writes: without the singleton the defaults are filled in memory. */
async function getSettings(): Promise<AdminSettings> {
  const doc = await Settings.findById(SETTINGS_ID).lean();
  return { contact: toContactSettings(doc?.contact) };
}

/** Public read: today the whole contact section is public by design (it feeds the site's buttons). */
async function getPublicSettings(): Promise<PublicSettings> {
  const settings = await getSettings();
  return { contact: settings.contact };
}

/**
 * `$set` by dot path per field sent, never the whole subdocument, so a partial update never clobbers
 * other fields or sibling sections. One audit entry per section write, with field NAMES only.
 */
async function updateContactSettings(
  input: ContactUpdate,
  actor: ActorContext,
): Promise<AdminSettings> {
  const setFields: Record<string, string | null> = {};
  const changed: string[] = [];
  for (const field of CONTACT_FIELDS) {
    const value = input[field];
    if (value === undefined) continue;
    setFields[`contact.${field}`] = value === "" ? null : value;
    changed.push(field);
  }

  await Settings.findOneAndUpdate({ _id: SETTINGS_ID }, { $set: setFields }, { upsert: true });

  await recordAudit({
    module: AuditModule.SETTINGS,
    action: AdminAction.SETTINGS_SECTION_UPDATED,
    actorId: actor.actorId,
    ip: actor.ip,
    userAgent: actor.userAgent,
    metadata: { section: "contact", fields: changed.join(",") },
  });
  requestRevalidation([CacheTag.SETTINGS]);

  return getSettings();
}

export { getSettings, getPublicSettings, updateContactSettings };
