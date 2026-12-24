import "server-only";

/**
 * Server-only configuration of the panel proxy (BACKEND_SECURITY §9). Read lazily on first use, so
 * `next build` never needs runtime secrets, but fail-fast: a missing or weak value throws a clear
 * error at the first request. Never `NEXT_PUBLIC_*`: none of this may reach the browser.
 */

interface ServerEnv {
  apiUrl: string;
  internalToken: string | undefined;
  trustProxyHops: number;
}

type Source = Record<string, string | undefined>;

const MIN_TOKEN_LENGTH = 48;
const MAX_HOPS = 10;

function readServerEnv(source: Source): ServerEnv {
  const isProduction = source.NODE_ENV === "production";

  const rawUrl = source.API_INTERNAL_URL?.trim();
  if (!rawUrl || !/^https?:\/\//.test(rawUrl)) {
    throw new Error("API_INTERNAL_URL es requerida y debe empezar con http:// o https://");
  }

  const token = source.INTERNAL_API_TOKEN?.trim() || undefined;
  if (token ? token.length < MIN_TOKEN_LENGTH : isProduction) {
    throw new Error(
      `INTERNAL_API_TOKEN es requerida y debe tener al menos ${MIN_TOKEN_LENGTH} caracteres`,
    );
  }

  const rawHops = source.TRUST_PROXY_HOPS?.trim();
  if (rawHops === undefined || rawHops === "") {
    if (isProduction) throw new Error("TRUST_PROXY_HOPS es requerida en producción");
  }
  const hops = rawHops ? Number(rawHops) : 0;
  if (!Number.isInteger(hops) || hops < 0 || hops > MAX_HOPS) {
    throw new Error(`TRUST_PROXY_HOPS debe ser un entero entre 0 y ${MAX_HOPS}`);
  }

  return { apiUrl: rawUrl.replace(/\/+$/, ""), internalToken: token, trustProxyHops: hops };
}

let cached: ServerEnv | undefined;

function serverEnv(): ServerEnv {
  cached ??= Object.freeze(readServerEnv(process.env));
  return cached;
}

export { readServerEnv, serverEnv };
export type { ServerEnv };
