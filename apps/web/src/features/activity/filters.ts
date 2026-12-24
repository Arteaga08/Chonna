import { AdminAction, AuditModule, AuthAction } from "@chonna/shared";
import { firstParam } from "@/lib/query-string";
import { isIsoDate, parsePage } from "@/lib/validators";

type RawParams = Record<string, string | string[] | undefined>;

interface ActivityFilters {
  module: string | undefined;
  action: string | undefined;
  from: string | undefined;
  to: string | undefined;
  page: number;
}

const MODULES: readonly string[] = Object.values(AuditModule);
const ACTIONS: readonly string[] = [...Object.values(AuthAction), ...Object.values(AdminAction)];

function parseActivityFilters(params: RawParams): ActivityFilters {
  const moduleParam = firstParam(params.module);
  const action = firstParam(params.action);
  const from = firstParam(params.from);
  const to = firstParam(params.to);
  return {
    module: moduleParam && MODULES.includes(moduleParam) ? moduleParam : undefined,
    action: action && ACTIONS.includes(action) ? action : undefined,
    from: isIsoDate(from) ? from : undefined,
    to: isIsoDate(to) ? to : undefined,
    page: parsePage(firstParam(params.page)),
  };
}

export { parseActivityFilters };
export type { ActivityFilters };
