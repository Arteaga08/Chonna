import type { AdminLead } from "@chonna/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeadDetail } from "@/features/leads/lead-detail";
import { apiServer, requireOk } from "@/lib/server/api";
import { isObjectId } from "@/lib/validators";

const metadata: Metadata = { title: "Prospecto" };

/** The Telegram and email alerts link here (/admin/leads/:id). */
async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Validated before any await-heavy work so a malformed id is a real 404, not a late notFound().
  if (!isObjectId(id)) notFound();
  const { data: lead } = await requireOk(await apiServer<AdminLead>(`/admin/leads/${id}`));
  return <LeadDetail key={lead.updatedAt} lead={lead} />;
}

export { metadata };
export default LeadPage;
