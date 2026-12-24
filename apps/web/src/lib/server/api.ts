import "server-only";
import type { ErrorCode, PaginationMeta } from "@chonna/shared";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ApiResult } from "../client/api";
import { serverEnv } from "./env";
import { resolveVisitorIp } from "./client-ip";
import type { Fetcher, ProxyConfig } from "./proxy";

/**
 * Server Components read the API server-to-server with the visitor's session cookie. Same contract
 * as the browser client (a result union, never throws) so pages decide what a failure means.
 */

interface CallContext {
  cookie: string | undefined;
  incoming: Headers;
}

const TIMEOUT_MS = 15_000;

async function requestApi<T>(
  path: string,
  context: CallContext,
  config: ProxyConfig,
  fetcher: Fetcher = fetch,
): Promise<ApiResult<T>> {
  const requestHeaders = new Headers({ accept: "application/json" });
  if (context.cookie) requestHeaders.set("cookie", context.cookie);
  if (config.internalToken) requestHeaders.set("x-internal-token", config.internalToken);
  requestHeaders.set("x-client-ip", resolveVisitorIp(context.incoming, config.trustProxyHops));

  let response: Response;
  try {
    response = await fetcher(`${config.apiUrl}/api/v1${path}`, {
      headers: requestHeaders,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, status: 0, code: undefined, errors: undefined, message: undefined };
  }

  let envelope: {
    data?: unknown;
    meta?: PaginationMeta;
    message?: string;
    code?: ErrorCode;
    errors?: Record<string, string>;
  } = {};
  try {
    envelope = (await response.json()) as typeof envelope;
  } catch {
    // A non-JSON body is treated as an empty envelope.
  }
  if (response.ok) return { ok: true, data: envelope.data as T, meta: envelope.meta };
  return {
    ok: false,
    status: response.status,
    code: envelope.code,
    errors: envelope.errors,
    message: envelope.message,
  };
}

async function apiServer<T>(path: string): Promise<ApiResult<T>> {
  const [cookieStore, incoming] = await Promise.all([cookies(), headers()]);
  return requestApi<T>(
    path,
    { cookie: cookieStore.toString() || undefined, incoming },
    serverEnv(),
  );
}

/**
 * For pages: unwraps a success, sends an expired session to the login and a missing resource to
 * the 404. Any other failure throws so `error.tsx` shows a friendly message (never the raw one).
 */
async function requireOk<T>(
  result: ApiResult<T>,
): Promise<{ data: T; meta: PaginationMeta | undefined }> {
  if (result.ok) return { data: result.data, meta: result.meta };
  if (result.status === 401) {
    const path = (await headers()).get("x-admin-path") ?? "/admin";
    redirect(`/admin/login?next=${encodeURIComponent(path)}`);
  }
  if (result.status === 404) notFound();
  throw new Error(`API respondió ${result.status}`);
}

export { apiServer, requireOk, requestApi };
