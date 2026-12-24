import { isValidCacheTag } from "@chonna/shared";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

/**
 * Asks the web to revalidate cached pages after public content changes. Server-to-server with a
 * shared secret in a header (BACKEND_SECURITY §6), never a user cookie. Fail-soft by contract: a
 * missing config, timeout, network error or non-2xx is logged and never thrown, so an edit in the
 * panel never fails because the web is down.
 */

const DEFAULT_TIMEOUT_MS = 5_000;

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

interface RevalidationConfig {
  url: string | undefined;
  secret: string | undefined;
  fetch: FetchLike;
  timeoutMs?: number;
}

let testOverride: RevalidationConfig | undefined;

function __setRevalidationForTests(config: RevalidationConfig | undefined): void {
  if (!env.isTest) throw new Error("__setRevalidationForTests solo puede usarse en NODE_ENV=test");
  testOverride = config;
}

function currentConfig(): RevalidationConfig {
  if (env.isTest && testOverride) return testOverride;
  return {
    url: env.webRevalidateUrl,
    secret: env.revalidateSecret,
    fetch: (url, init) => fetch(url, init),
  };
}

/** Resolves true only when the web confirmed the revalidation. Never throws. */
async function revalidateWeb(tags: string[]): Promise<boolean> {
  const config = currentConfig();
  const validTags = [...new Set(tags)].filter(isValidCacheTag);
  if (validTags.length === 0) return false;

  if (!config.url || !config.secret) {
    logger.debug({ tags: validTags }, "Revalidación del web omitida: no está configurada");
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await config.fetch(config.url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": config.secret },
      body: JSON.stringify({ tags: validTags }),
      signal: controller.signal,
    });
    if (!response.ok) {
      logger.warn({ status: response.status, tags: validTags }, "El web rechazó la revalidación");
      return false;
    }
    return true;
  } catch (error) {
    logger.warn({ err: error, tags: validTags }, "No se pudo revalidar el web");
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Fire-and-forget variant for services: the response to the admin never waits for the web. */
function requestRevalidation(tags: string[]): void {
  void revalidateWeb(tags);
}

export { revalidateWeb, requestRevalidation, __setRevalidationForTests };
export type { RevalidationConfig };
