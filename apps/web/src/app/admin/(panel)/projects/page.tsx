import type { AdminProject, AdminService } from "@chonna/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { BriefcaseIcon, PlusIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { parseProjectFilters } from "@/features/projects/filters";
import { ProjectsFilters } from "@/features/projects/projects-filters";
import { ProjectsList } from "@/features/projects/projects-list";
import { buildQuery } from "@/lib/query-string";
import { apiServer, requireOk } from "@/lib/server/api";

const metadata: Metadata = { title: "Proyectos" };

const PAGE_SIZE = 20;
const NEW_LINK =
  "inline-flex h-11 items-center gap-2 rounded-lg bg-brand px-4 text-lg font-medium text-cream hover:bg-brand-strong";

async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseProjectFilters(await searchParams);
  const [projectsResult, servicesResult] = await Promise.all([
    apiServer<AdminProject[]>(`/admin/projects${buildQuery({ ...filters, limit: PAGE_SIZE })}`),
    apiServer<AdminService[]>("/admin/services?limit=100"),
  ]);
  const { data: projects, meta } = await requireOk(projectsResult);
  const { data: services } = await requireOk(servicesResult);
  const hasFilters = Boolean(
    filters.status || filters.service || filters.featured || filters.search,
  );

  return (
    <>
      <PageHeader
        title="Proyectos"
        subtitle="Los casos de estudio del portafolio."
        actions={
          <Link href="/admin/projects/new" className={NEW_LINK}>
            <PlusIcon width={18} height={18} />
            Nuevo proyecto
          </Link>
        }
      />
      <ProjectsFilters filters={filters} services={services} />
      {projects.length === 0 ? (
        <EmptyState
          icon={<BriefcaseIcon width={32} height={32} />}
          title={hasFilters ? "No hay proyectos con esos filtros" : "Aún no hay proyectos"}
          description={
            hasFilters
              ? "Prueba quitando algún filtro o cambiando la búsqueda."
              : "Crea el primer caso de estudio como borrador."
          }
        />
      ) : (
        <ProjectsList projects={projects} />
      )}
      {meta && (
        <Pagination
          meta={meta}
          hrefFor={(page) => `/admin/projects${buildQuery({ ...filters, page })}`}
        />
      )}
    </>
  );
}

export { metadata };
export default ProjectsPage;
