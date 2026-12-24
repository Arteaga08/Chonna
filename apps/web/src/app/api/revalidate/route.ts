import { revalidateTag } from "next/cache";
import { isValidCacheTag } from "@chonna/shared";
import { configuredSecret, isValidSecret } from "@/lib/revalidate-secret";

/**
 * Called by the API (server-to-server) after public content changes. Authenticated by a shared
 * secret header, never by a user cookie (BACKEND_SECURITY §6). Only tags from the closed list in
 * @chonna/shared are accepted; they expire immediately so the next visit gets fresh data.
 */

// Next parses this segment config statically: it must be an inline export.
export const dynamic = "force-dynamic";

const MAX_TAGS = 20;

function fail(status: number, message: string): Response {
  return Response.json({ status: "fail", message }, { status });
}

async function POST(request: Request): Promise<Response> {
  const secret = configuredSecret();
  if (!secret) return fail(503, "La revalidación no está configurada");
  if (!isValidSecret(request.headers.get("x-revalidate-secret"), secret)) {
    return fail(401, "No autorizado");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "El cuerpo de la solicitud no es un JSON válido");
  }

  const tags = (body as { tags?: unknown } | null)?.tags;
  if (
    !Array.isArray(tags) ||
    tags.length === 0 ||
    tags.length > MAX_TAGS ||
    !tags.every((tag): tag is string => typeof tag === "string" && isValidCacheTag(tag))
  ) {
    return fail(400, "Etiquetas de caché inválidas");
  }

  for (const tag of new Set(tags)) revalidateTag(tag, { expire: 0 });
  return Response.json({ status: "success", message: "Revalidado", data: { tags } });
}

export { POST };
