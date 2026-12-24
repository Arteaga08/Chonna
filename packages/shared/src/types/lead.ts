import type { LeadStatus } from "../enums/lead-status.js";

/** Body of POST /leads. `website` is the honeypot: real visitors leave it empty. */
interface PublicLeadInput {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  service?: string;
  message: string;
  privacyAccepted: true;
  website?: string;
}

interface ActorRef {
  id: string;
  name: string;
}

interface LeadStatusChange {
  from: LeadStatus;
  to: LeadStatus;
  changedAt: string;
  actor: ActorRef | null;
}

interface AdminLead {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  service: { id: string; name: string } | null;
  message: string;
  status: LeadStatus;
  statusHistory: LeadStatusChange[];
  privacyAcceptedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type { PublicLeadInput, ActorRef, LeadStatusChange, AdminLead };
