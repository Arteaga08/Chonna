import { resolveVisitorIp } from "./client-ip";

/**
 * Server-to-server forwarding of /api/v1/* to the API. The browser only ever talks to this origin,
 * so session cookies stay first-party. The internal token and the visitor IP are added here and the
 * browser can never set them: request headers are an allow-list, everything else is dropped.
 */

interface ProxyConfig {
  apiUrl: string;
  internalToken: string | undefined;
  trustProxyHops: number;
}

type Fetcher = (url: string, init: RequestInit & { duplex?: "half" }) => Promise<Response>;

interface UpstreamRequest {
  url: string;
  method: string;
  headers: Headers;
  timeoutMs: number;
}

const FORWARDED_REQUEST_HEADERS = [
  "cookie",
  "content-type",
  "content-length",
  "origin",
  "referer",
  "user-agent",
  "accept",
];
const DROPPED_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "content-encoding",
  "content-length",
  "set-cookie",
  "cache-control",
]);
const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;
const DEFAULT_TIMEOUT_MS = 30_000;
const IMAGE_UPLOAD_TIMEOUT_MS = 90_000;
const UNREACHABLE_MESSAGE = "No pudimos conectar con el servidor, intenta de nuevo";

function isSafePath(segments: readonly string[]): boolean {
  return segments.length > 0 && segments.every((segment) => SAFE_SEGMENT.test(segment));
}

function buildUpstreamRequest(
  request: Request,
  segments: readonly string[],
  config: ProxyConfig,
): UpstreamRequest {
  const { search } = new URL(request.url);
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  if (config.internalToken) headers.set("x-internal-token", config.internalToken);
  // Always sent: with a valid token, a missing x-client-ip would read as "server request" and skip
  // the visitor's rate limit on the API side.
  headers.set("x-client-ip", resolveVisitorIp(request.headers, config.trustProxyHops));

  const isImageUpload = segments.join("/") === "admin/media/images";
  return {
    url: `${config.apiUrl}/api/v1/${segments.join("/")}${search}`,
    method: request.method,
    headers,
    timeoutMs: isImageUpload ? IMAGE_UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS,
  };
}

function failure(status: number, message: string): Response {
  return Response.json(
    { status: status >= 500 ? "error" : "fail", message },
    {
      status,
      headers: { "cache-control": "no-store" },
    },
  );
}

async function forwardToApi(
  request: Request,
  segments: readonly string[],
  config: ProxyConfig,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  if (!isSafePath(segments)) return failure(404, "No encontramos lo que buscas");

  const upstream = buildUpstreamRequest(request, segments, config);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  let response: Response;
  try {
    response = await fetcher(upstream.url, {
      method: upstream.method,
      headers: upstream.headers,
      body: hasBody ? request.body : undefined,
      duplex: "half",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(upstream.timeoutMs),
    });
  } catch {
    return failure(502, UNREACHABLE_MESSAGE);
  }

  const headers = new Headers();
  response.headers.forEach((value, name) => {
    if (!DROPPED_RESPONSE_HEADERS.has(name.toLowerCase())) headers.set(name, value);
  });
  for (const cookie of response.headers.getSetCookie()) headers.append("set-cookie", cookie);
  headers.set("cache-control", "no-store");

  return new Response(response.body, { status: response.status, headers });
}

export { forwardToApi, buildUpstreamRequest, isSafePath };
export type { ProxyConfig, Fetcher };
