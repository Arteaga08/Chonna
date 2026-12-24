import { LeadStatus } from "../enums/lead-status.js";
import { ProjectStatus } from "../enums/project-status.js";

/** Spanish labels shown in the panel for each status. */
const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  [ProjectStatus.DRAFT]: "Borrador",
  [ProjectStatus.PUBLISHED]: "Publicado",
  [ProjectStatus.ARCHIVED]: "Archivado",
};

const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  [LeadStatus.NEW]: "Nuevo",
  [LeadStatus.CONTACTED]: "Contactado",
  [LeadStatus.ARCHIVED]: "Archivado",
};

export { PROJECT_STATUS_LABELS, LEAD_STATUS_LABELS };
