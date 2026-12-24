import { LeadStatus } from "@chonna/shared";

interface LeadTransition {
  to: LeadStatus;
  label: string;
}

/** Mirror of the API rule (new -> contacted -> archived -> new): only the valid move is offered. */
const TRANSITIONS: Record<LeadStatus, LeadTransition> = {
  [LeadStatus.NEW]: { to: LeadStatus.CONTACTED, label: "Marcar como contactado" },
  [LeadStatus.CONTACTED]: { to: LeadStatus.ARCHIVED, label: "Archivar" },
  [LeadStatus.ARCHIVED]: { to: LeadStatus.NEW, label: "Reabrir" },
};

function nextLeadTransition(status: LeadStatus): LeadTransition {
  return TRANSITIONS[status];
}

export { nextLeadTransition };
export type { LeadTransition };
