import { LEAD_STATUS_LABELS, LeadStatus } from "@chonna/shared";
import { Badge, type BadgeTone } from "@/components/ui/badge";

const TONES: Record<LeadStatus, BadgeTone> = {
  [LeadStatus.NEW]: "brand",
  [LeadStatus.CONTACTED]: "success",
  [LeadStatus.ARCHIVED]: "neutral",
};

function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return <Badge tone={TONES[status]}>{LEAD_STATUS_LABELS[status]}</Badge>;
}

export { LeadStatusBadge };
