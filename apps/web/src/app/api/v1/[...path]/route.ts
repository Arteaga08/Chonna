import { serverEnv } from "@/lib/server/env";
import { forwardToApi } from "@/lib/server/proxy";

/**
 * Same-origin gateway to the API for the panel's browser code. Logic lives in lib/server/proxy.ts.
 */

// Next parses this segment config statically: it must be an inline export.
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function handle(request: Request, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  return forwardToApi(request, path, serverEnv());
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
