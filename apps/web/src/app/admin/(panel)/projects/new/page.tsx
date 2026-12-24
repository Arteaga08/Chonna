import type { AdminService } from "@chonna/shared";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ProjectCreate } from "@/features/projects/project-create";
import { apiServer, requireOk } from "@/lib/server/api";

const metadata: Metadata = { title: "Nuevo proyecto" };

async function NewProjectPage() {
  const { data: services } = await requireOk(
    await apiServer<AdminService[]>("/admin/services?limit=100"),
  );
  return (
    <>
      <PageHeader
        title="Nuevo proyecto"
        subtitle="Empieza con el título; el resto puedes completarlo después. Se guarda como borrador."
      />
      <ProjectCreate
        services={services.map(({ id, name, isActive }) => ({ id, name, isActive }))}
      />
    </>
  );
}

export { metadata };
export default NewProjectPage;
