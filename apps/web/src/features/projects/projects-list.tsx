import type { AdminProject } from "@chonna/shared";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import { formatDateTime } from "@/lib/format";
import { ProjectStatusBadge } from "./project-status-badge";

function servicesText(project: AdminProject): string {
  return project.services.length
    ? project.services.map((service) => service.name).join(", ")
    : "Sin servicio";
}

function ProjectsList({ projects }: { projects: readonly AdminProject[] }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
        <table className="w-full text-left text-lg">
          <caption className="sr-only">Proyectos</caption>
          <thead className="border-b border-line bg-surface-raised text-base text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Proyecto
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Servicios
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Año
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Actualizado
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Estado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {projects.map((project) => (
              <tr key={project.id} className="hover:bg-brand-soft/50">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/projects/${project.id}`}
                    className="font-medium text-brand underline-offset-4 hover:underline"
                  >
                    {decodeXssEntities(project.title)}
                  </Link>
                  <p className="text-base text-ink-muted">
                    {project.client.name ? decodeXssEntities(project.client.name) : "Sin cliente"}
                  </p>
                </td>
                <td className="px-4 py-3">{servicesText(project)}</td>
                <td className="px-4 py-3">
                  {project.year ?? <span className="text-ink-muted">—</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                  {formatDateTime(project.updatedAt)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <ProjectStatusBadge status={project.status} />
                    {project.featured && <Badge tone="brand">Destacado</Badge>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {projects.map((project) => (
          <li key={project.id}>
            <Link
              href={`/admin/projects/${project.id}`}
              className="block rounded-2xl border border-line bg-surface p-4 active:bg-brand-soft/50"
            >
              <p className="text-xl font-medium text-brand">{decodeXssEntities(project.title)}</p>
              <p className="text-base text-ink-muted">
                {project.client.name ? decodeXssEntities(project.client.name) : "Sin cliente"}
                {project.year ? ` · ${project.year}` : ""}
              </p>
              <p className="mt-2 text-base">{servicesText(project)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <ProjectStatusBadge status={project.status} />
                {project.featured && <Badge tone="brand">Destacado</Badge>}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export { ProjectsList };
