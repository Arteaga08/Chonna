import {
  LEAD_STATUS_LABELS,
  type AdminAction,
  type AuditAction,
  type AuditModule,
  type AuthAction,
  type LeadStatus,
} from "@chonna/shared";

/** Spanish names for the activity view. Typed against the shared enums, so a new action fails to compile here. */

const ACTION_LABELS: Record<AuthAction | AdminAction, string> = {
  LOGIN_SUCCEEDED: "Inició sesión",
  LOGIN_FAILED: "Intento de acceso fallido",
  TWO_FACTOR_FAILED: "Código de verificación incorrecto",
  TWO_FACTOR_LOCKED: "Cuenta bloqueada por intentos de código",
  TWO_FACTOR_ENABLED: "Activó la verificación en dos pasos",
  TWO_FACTOR_RESET: "Se reinició la verificación en dos pasos",
  SESSION_REUSE_DETECTED: "Se detectó el reuso de una sesión",
  LOGOUT: "Cerró sesión",
  LOGOUT_ALL: "Cerró todas sus sesiones",
  ADMIN_SEEDED: "Se creó la cuenta de administración",
  ADMIN_SESSIONS_REVOKED: "Se revocaron las sesiones",
  SERVICE_CREATED: "Creó un servicio",
  SERVICE_UPDATED: "Editó un servicio",
  SERVICE_DELETED: "Eliminó un servicio",
  SERVICES_REORDERED: "Reordenó los servicios",
  PROJECT_CREATED: "Creó un proyecto",
  PROJECT_UPDATED: "Editó un proyecto",
  PROJECT_PUBLISHED: "Publicó un proyecto",
  PROJECT_ARCHIVED: "Archivó un proyecto",
  PROJECT_DELETED: "Eliminó un proyecto",
  PROJECT_GALLERY_UPDATED: "Cambió la galería de un proyecto",
  PROJECT_GALLERY_REORDERED: "Reordenó la galería de un proyecto",
  MEDIA_UPLOADED: "Subió un archivo",
  MEDIA_DELETED: "Eliminó un archivo",
  LEAD_STATUS_CHANGED: "Cambió el estado de un prospecto",
  SETTINGS_SECTION_UPDATED: "Editó los ajustes",
};

const MODULE_LABELS: Record<AuditModule, string> = {
  auth: "Acceso",
  settings: "Ajustes",
  services: "Servicios",
  projects: "Proyectos",
  media: "Archivos",
  leads: "Prospectos",
};

const SETTINGS_SECTION_LABELS: Record<string, string> = { contact: "Contacto" };
const FOLDER_LABELS: Record<string, string> = {
  services: "servicios",
  projects: "proyectos",
  clients: "clientes",
};
const VIA_LABELS: Record<string, string> = {
  twoFactor: "Con verificación en dos pasos",
  enrollment: "Al activar el 2FA",
};

type Metadata = Record<string, string | number | boolean> | null;

function statusLabel(value: unknown): string {
  return LEAD_STATUS_LABELS[value as LeadStatus] ?? String(value);
}

/** One readable line per entry. Metadata never carries field values (the API guarantees it). */
function describeMetadata(action: AuditAction, metadata: Metadata): string {
  if (!metadata || Object.keys(metadata).length === 0) return "";

  if (action === "LEAD_STATUS_CHANGED")
    return `${statusLabel(metadata.from)} → ${statusLabel(metadata.to)}`;

  if (action === "SETTINGS_SECTION_UPDATED") {
    const section = SETTINGS_SECTION_LABELS[String(metadata.section)] ?? String(metadata.section);
    const fields = String(metadata.fields ?? "")
      .split(",")
      .filter(Boolean)
      .join(", ");
    return fields ? `${section}: ${fields}` : section;
  }

  if (action === "MEDIA_UPLOADED" || action === "MEDIA_DELETED") {
    const kind = metadata.resourceType === "video" ? "Video" : "Imagen";
    const folder = metadata.folder ? FOLDER_LABELS[String(metadata.folder)] : undefined;
    return folder ? `${kind} · ${folder}` : kind;
  }

  if (action === "ADMIN_SEEDED")
    return metadata.outcome === "updated" ? "Cuenta actualizada" : "Cuenta nueva";

  if (typeof metadata.via === "string" && VIA_LABELS[metadata.via])
    return VIA_LABELS[metadata.via]!;

  return Object.entries(metadata)
    .map(([key, value]) => `${key}: ${value}`)
    .join(" · ");
}

export { ACTION_LABELS, MODULE_LABELS, describeMetadata };
