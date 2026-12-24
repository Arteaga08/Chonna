import type { ErrorCode, PaginationMeta } from "@chonna/shared";

/**
 * Browser-side client for the same-origin proxy (/api/v1/*). Never throws: every outcome is a
 * discriminated union the forms map to inline messages. An expired access token triggers one
 * shared refresh and a single retry; if the session cannot be renewed the user goes to the login.
 */

type ApiSuccess<T> = { ok: true; data: T; meta: PaginationMeta | undefined };
type ApiFailure = {
  ok: false;
  /** 0 = the request never reached the server (network, offline). */
  status: number;
  code: ErrorCode | undefined;
  errors: Record<string, string> | undefined;
  message: string | undefined;
};
type ApiResult<T> = ApiSuccess<T> | ApiFailure;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  json?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

const BASE = "/api/v1";
const LOGIN_PATH = "/admin/login";
const REFRESH_PATH = "/auth/refresh";
const EXPIRED_CODES = new Set<string>(["SESSION_EXPIRED", "UNAUTHENTICATED"]);

interface Envelope {
  data?: unknown;
  meta?: PaginationMeta;
  message?: string;
  code?: ErrorCode;
  errors?: Record<string, string>;
}

async function readEnvelope(response: Response): Promise<Envelope> {
  try {
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null ? (body as Envelope) : {};
  } catch {
    return {};
  }
}

async function send<T>(path: string, options: RequestOptions): Promise<ApiResult<T>> {
  const headers = new Headers();
  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.json);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
    });
  } catch {
    return { ok: false, status: 0, code: undefined, errors: undefined, message: undefined };
  }

  const envelope = await readEnvelope(response);
  if (response.ok) return { ok: true, data: envelope.data as T, meta: envelope.meta };
  return {
    ok: false,
    status: response.status,
    code: envelope.code,
    errors: envelope.errors,
    message: envelope.message,
  };
}

let refreshInFlight: Promise<boolean> | undefined;
let redirecting = false;

/** One refresh shared by every request that finds the access token expired at the same time. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= send<null>(REFRESH_PATH, { method: "POST" })
    .then((result) => result.ok)
    .finally(() => {
      refreshInFlight = undefined;
    });
  return refreshInFlight;
}

function goToLogin(): void {
  if (redirecting) return;
  redirecting = true;
  const next = encodeURIComponent(`${location.pathname}${location.search}`);
  // A full navigation on purpose: it drops client state and lets the server guard re-check the session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign(`${LOGIN_PATH}?next=${next}`);
}

/** Test hook: the redirect guard is module state. */
function resetSessionRedirect(): void {
  redirecting = false;
  refreshInFlight = undefined;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const result = await send<T>(path, options);
  const expired =
    !result.ok &&
    result.status === 401 &&
    result.code !== undefined &&
    EXPIRED_CODES.has(result.code);
  if (!expired || path.startsWith("/auth/")) return result;

  if (await refreshSession()) {
    // A FormData body is single-use only for streams; ours are Blobs, safe to resend.
    return send<T>(path, options);
  }
  goToLogin();
  return result;
}

export { apiRequest, resetSessionRedirect };
export type { ApiResult, ApiFailure, ApiSuccess, RequestOptions };
