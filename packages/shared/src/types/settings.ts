/** Contact section of the settings singleton. `null` = not set. */
interface ContactSettings {
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  tiktok: string | null;
  facebook: string | null;
  linkedin: string | null;
}

interface AdminSettings {
  contact: ContactSettings;
}

/** What the public site may read. */
interface PublicSettings {
  contact: ContactSettings;
}

export type { ContactSettings, AdminSettings, PublicSettings };
