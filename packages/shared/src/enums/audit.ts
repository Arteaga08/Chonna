/** Area of the system an audit entry belongs to; the panel's activity view filters by it. */
const AuditModule = {
  AUTH: "auth",
  SETTINGS: "settings",
  SERVICES: "services",
  PROJECTS: "projects",
  MEDIA: "media",
  LEADS: "leads",
} as const;

type AuditModule = (typeof AuditModule)[keyof typeof AuditModule];

/** Audit-trail actions emitted by the admin domain endpoints. */
const AdminAction = {
  SERVICE_CREATED: "SERVICE_CREATED",
  SERVICE_UPDATED: "SERVICE_UPDATED",
  SERVICE_DELETED: "SERVICE_DELETED",
  SERVICES_REORDERED: "SERVICES_REORDERED",
  PROJECT_CREATED: "PROJECT_CREATED",
  PROJECT_UPDATED: "PROJECT_UPDATED",
  PROJECT_PUBLISHED: "PROJECT_PUBLISHED",
  PROJECT_ARCHIVED: "PROJECT_ARCHIVED",
  PROJECT_DELETED: "PROJECT_DELETED",
  PROJECT_GALLERY_UPDATED: "PROJECT_GALLERY_UPDATED",
  PROJECT_GALLERY_REORDERED: "PROJECT_GALLERY_REORDERED",
  MEDIA_UPLOADED: "MEDIA_UPLOADED",
  MEDIA_DELETED: "MEDIA_DELETED",
  LEAD_STATUS_CHANGED: "LEAD_STATUS_CHANGED",
  SETTINGS_SECTION_UPDATED: "SETTINGS_SECTION_UPDATED",
} as const;

type AdminAction = (typeof AdminAction)[keyof typeof AdminAction];

export { AuditModule, AdminAction };
