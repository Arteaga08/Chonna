import type { AdminService } from "@chonna/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { ServiceForm } from "@/features/services/service-form";
import { apiServer, requireOk } from "@/lib/server/api";
import { isObjectId } from "@/lib/validators";

const metadata: Metadata = { title: "Editar servicio" };

async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  const { data: service } = await requireOk(await apiServer<AdminService>(`/admin/services/${id}`));
  return (
    <>
      <PageHeader
        title={service.name}
        subtitle={`Dirección en el sitio: /servicios/${service.slug}`}
      />
      <ServiceForm key={service.updatedAt} service={service} />
    </>
  );
}

export { metadata };
export default EditServicePage;
