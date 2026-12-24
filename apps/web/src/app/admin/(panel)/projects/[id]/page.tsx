import type { AdminProject, AdminService } from "@chonna/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { ProjectWorkspace } from "@/features/projects/project-workspace";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import { apiServer, requireOk } from "@/lib/server/api";
import { isObjectId } from "@/lib/validators";

const metadata: Metadata = { title: "Editar proyecto" };

async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  const [projectResult, servicesResult] = await Promise.all([
    apiServer<AdminProject>(`/admin/projects/${id}`),
    apiServer<AdminService[]>("/admin/services?limit=100"),
  ]);
  const { data: project } = await requireOk(projectResult);
  const { data: services } = await requireOk(servicesResult);
  return (
    <>
      <PageHeader title={decodeXssEntities(project.title)} subtitle="Edita el caso y su galería." />
      <ProjectWorkspace
        initialProject={project}
        services={services.map(({ id: serviceId, name, isActive }) => ({
          id: serviceId,
          name,
          isActive,
        }))}
      />
    </>
  );
}

export { metadata };
export default EditProjectPage;
