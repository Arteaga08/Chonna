"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/client/api";
import { RESUME_MARKER_KEY, shouldAttemptResume } from "./login-machine";

/**
 * Arriving at the login with `?next=` usually means the 15-minute access token lapsed while the
 * 30-day refresh cookie is still alive. The server cannot renew it while rendering (the refresh
 * cookie only travels on /api/v1/auth), so the browser tries once before showing the form.
 */
function useSilentResume(next: string | undefined): boolean {
  const router = useRouter();
  const [checking, setChecking] = useState(next !== undefined);

  useEffect(() => {
    if (next === undefined) return;
    const marker = sessionStorage.getItem(RESUME_MARKER_KEY);
    if (!shouldAttemptResume(marker)) {
      sessionStorage.removeItem(RESUME_MARKER_KEY);
      // Deferred: state is only set from async callbacks, never synchronously inside the effect.
      void Promise.resolve().then(() => setChecking(false));
      return;
    }
    sessionStorage.setItem(RESUME_MARKER_KEY, "1");
    let cancelled = false;
    void apiRequest<null>("/auth/refresh", { method: "POST" }).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        router.replace(next);
        router.refresh();
        return;
      }
      sessionStorage.removeItem(RESUME_MARKER_KEY);
      setChecking(false);
    });
    return () => {
      cancelled = true;
    };
  }, [next, router]);

  return checking;
}

export { useSilentResume };
