import "server-only";
import { UserRole, type AuthSessionResponse, type PublicUser } from "@chonna/shared";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { ApiResult } from "../client/api";
import { apiServer } from "./api";

/**
 * Panel guard: the session is validated against the backend (`/auth/me`, no-store), never by the
 * mere presence of a cookie.
 */

function resolveSession(result: ApiResult<AuthSessionResponse>): PublicUser | null {
  if (!result.ok) return null;
  const user = result.data?.user;
  if (!user || typeof user.id !== "string" || user.role !== UserRole.ADMIN) return null;
  return user;
}

async function requireSession(): Promise<PublicUser> {
  const user = resolveSession(await apiServer<AuthSessionResponse>("/auth/me"));
  if (user) return user;
  const path = (await headers()).get("x-admin-path") ?? "/admin";
  redirect(`/admin/login?next=${encodeURIComponent(path)}`);
}

export { resolveSession, requireSession };
