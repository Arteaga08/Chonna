import type { ContactSettings } from "@chonna/shared";

type ContactKey = keyof ContactSettings;
type ContactFormValues = Record<ContactKey, string>;
type ContactPatch = Partial<Record<ContactKey, string | null>>;

const CONTACT_KEYS: readonly ContactKey[] = [
  "whatsapp",
  "email",
  "instagram",
  "tiktok",
  "facebook",
  "linkedin",
];

function toFormValues(contact: ContactSettings): ContactFormValues {
  return Object.fromEntries(
    CONTACT_KEYS.map((key) => [key, contact[key] ?? ""]),
  ) as ContactFormValues;
}

/** Only what changed goes to the API; emptying a field sends `null`, which clears it. */
function buildContactPatch(stored: ContactSettings, values: ContactFormValues): ContactPatch {
  const patch: ContactPatch = {};
  for (const key of CONTACT_KEYS) {
    const next = values[key].trim();
    const current = stored[key] ?? "";
    if (next === current) continue;
    patch[key] = next === "" ? null : next;
  }
  return patch;
}

export { CONTACT_KEYS, toFormValues, buildContactPatch };
export type { ContactKey, ContactFormValues, ContactPatch };
