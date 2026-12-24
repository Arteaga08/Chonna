import { LeadStatus } from "@chonna/shared";
import { firstParam } from "@/lib/query-string";
import { isIsoDate, isObjectId, parsePage } from "@/lib/validators";

type RawParams = Record<string, string | string[] | undefined>;
type LeadSort = "-createdAt" | "createdAt";

interface LeadFilters {
  status: LeadStatus | undefined;
  service: string | undefined;
  from: string | undefined;
  to: string | undefined;
  search: string | undefined;
  sort: LeadSort | undefined;
  page: number;
}

const SEARCH_MAX = 100;

/** URL params -> filters the API accepts. Invalid values are dropped, never forwarded. */
function parseLeadFilters(params: RawParams): LeadFilters {
  const status = firstParam(params.status);
  const service = firstParam(params.service);
  const from = firstParam(params.from);
  const to = firstParam(params.to);
  const sort = firstParam(params.sort);
  return {
    status: (Object.values(LeadStatus) as string[]).includes(status ?? "")
      ? (status as LeadStatus)
      : undefined,
    service: isObjectId(service) ? service : undefined,
    from: isIsoDate(from) ? from : undefined,
    to: isIsoDate(to) ? to : undefined,
    search: firstParam(params.search)?.slice(0, SEARCH_MAX),
    sort: sort === "createdAt" || sort === "-createdAt" ? sort : undefined,
    page: parsePage(firstParam(params.page)),
  };
}

export { parseLeadFilters };
export type { LeadFilters, LeadSort };
