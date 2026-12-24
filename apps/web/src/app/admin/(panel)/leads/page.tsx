import type { AdminLead, AdminService } from "@chonna/shared";
import type { Metadata } from "next";
import { InboxIcon } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { parseLeadFilters } from "@/features/leads/filters";
import { LeadsFilters } from "@/features/leads/leads-filters";
import { LeadsList } from "@/features/leads/leads-list";
import { apiServer, requireOk } from "@/lib/server/api";
import { buildQuery } from "@/lib/query-string";

const metadata: Metadata = { title: "Prospectos" };

const PAGE_SIZE = 20;

interface LeadsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function LeadsPage({ searchParams }: LeadsPageProps) {
  const filters = parseLeadFilters(await searchParams);
  const query = buildQuery({ ...filters, limit: PAGE_SIZE });
  const [leadsResult, servicesResult] = await Promise.all([
    apiServer<AdminLead[]>(`/admin/leads${query}`),
    apiServer<AdminService[]>("/admin/services?limit=100"),
  ]);
  const { data: leads, meta } = await requireOk(leadsResult);
  const { data: services } = await requireOk(servicesResult);

  const hasFilters = Boolean(
    filters.status || filters.service || filters.from || filters.to || filters.search,
  );
  const hrefFor = (page: number) => `/admin/leads${buildQuery({ ...filters, page })}`;

  return (
    <>
      <PageHeader title="Prospectos" subtitle="Mensajes que llegan por el formulario del sitio." />
      <LeadsFilters filters={filters} services={services} />
      {leads.length === 0 ? (
        <EmptyState
          icon={<InboxIcon width={32} height={32} />}
          title={hasFilters ? "No hay prospectos con esos filtros" : "Aún no llegan prospectos"}
          description={
            hasFilters
              ? "Prueba quitando algún filtro o cambiando la búsqueda."
              : "Cuando alguien llene el formulario del sitio, aparecerá aquí."
          }
        />
      ) : (
        <LeadsList leads={leads} />
      )}
      {meta && <Pagination meta={meta} hrefFor={hrefFor} />}
    </>
  );
}

export { metadata };
export default LeadsPage;
