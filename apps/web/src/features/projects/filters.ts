import { ProjectStatus } from "@chonna/shared";
import { firstParam } from "@/lib/query-string";
import { isObjectId, parsePage } from "@/lib/validators";

type RawParams = Record<string, string | string[] | undefined>;

interface ProjectFilters {
  status: ProjectStatus | undefined;
  service: string | undefined;
  featured: true | undefined;
  search: string | undefined;
  page: number;
}

function parseProjectFilters(params: RawParams): ProjectFilters {
  const status = firstParam(params.status);
  const service = firstParam(params.service);
  return {
    status: (Object.values(ProjectStatus) as string[]).includes(status ?? "")
      ? (status as ProjectStatus)
      : undefined,
    service: isObjectId(service) ? service : undefined,
    featured: firstParam(params.featured) === "true" ? true : undefined,
    search: firstParam(params.search)?.slice(0, 100),
    page: parsePage(firstParam(params.page)),
  };
}

export { parseProjectFilters };
export type { ProjectFilters };
