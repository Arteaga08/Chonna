import { PROJECT_STATUS_LABELS, ProjectStatus } from "@chonna/shared";
import { Badge, type BadgeTone } from "@/components/ui/badge";

const TONES: Record<ProjectStatus, BadgeTone> = {
  [ProjectStatus.DRAFT]: "neutral",
  [ProjectStatus.PUBLISHED]: "success",
  [ProjectStatus.ARCHIVED]: "warning",
};

function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge tone={TONES[status]}>{PROJECT_STATUS_LABELS[status]}</Badge>;
}

export { ProjectStatusBadge };
