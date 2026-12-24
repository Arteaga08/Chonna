import type { AuditLogEntry } from "@chonna/shared";
import type { Metadata } from "next";
import { ActivityIcon } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ActivityFiltersBar } from "@/features/activity/activity-filters";
import { ActivityList } from "@/features/activity/activity-list";
import { parseActivityFilters } from "@/features/activity/filters";
import { buildQuery } from "@/lib/query-string";
import { apiServer, requireOk } from "@/lib/server/api";

const metadata: Metadata = { title: "Actividad" };

const PAGE_SIZE = 20;

async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseActivityFilters(await searchParams);
  const { data: entries, meta } = await requireOk(
    await apiServer<AuditLogEntry[]>(
      `/admin/audit-logs${buildQuery({ ...filters, limit: PAGE_SIZE })}`,
    ),
  );
  const hasFilters = Boolean(filters.module || filters.action || filters.from || filters.to);

  return (
    <>
      <PageHeader title="Actividad" subtitle="Quién hizo qué en el panel y cuándo." />
      <ActivityFiltersBar filters={filters} />
      {entries.length === 0 ? (
        <EmptyState
          icon={<ActivityIcon width={32} height={32} />}
          title={hasFilters ? "No hay actividad con esos filtros" : "Aún no hay actividad"}
          description={hasFilters ? "Prueba quitando algún filtro." : undefined}
        />
      ) : (
        <ActivityList entries={entries} />
      )}
      {meta && (
        <Pagination
          meta={meta}
          hrefFor={(page) => `/admin/activity${buildQuery({ ...filters, page })}`}
        />
      )}
    </>
  );
}

export { metadata };
export default ActivityPage;
