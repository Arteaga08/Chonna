import type { AdminService } from "@chonna/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { LayersIcon, PlusIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ServicesManager } from "@/features/services/services-manager";
import { apiServer, requireOk } from "@/lib/server/api";

const metadata: Metadata = { title: "Servicios" };

const NEW_LINK =
  "inline-flex h-11 items-center gap-2 rounded-lg bg-brand px-4 text-lg font-medium text-cream hover:bg-brand-strong";

async function ServicesPage() {
  const { data: services } = await requireOk(
    await apiServer<AdminService[]>("/admin/services?limit=100"),
  );
  return (
    <>
      <PageHeader
        title="Servicios"
        subtitle="Lo que ofrece Chonna, en el orden en que aparece en el sitio."
        actions={
          <Link href="/admin/services/new" className={NEW_LINK}>
            <PlusIcon width={18} height={18} />
            Nuevo servicio
          </Link>
        }
      />
      {services.length === 0 ? (
        <EmptyState
          icon={<LayersIcon width={32} height={32} />}
          title="Aún no hay servicios"
          description="Crea el primero para que aparezca en el sitio."
        />
      ) : (
        // Remount when the server data changes, so local order/toggle state restarts from the truth.
        <ServicesManager
          key={services.map((service) => `${service.id}:${service.updatedAt}`).join("|")}
          services={services}
        />
      )}
    </>
  );
}

export { metadata };
export default ServicesPage;
