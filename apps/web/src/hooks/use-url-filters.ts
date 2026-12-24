"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { buildQuery } from "@/lib/query-string";

/**
 * Filters live in the URL (shareable, back-button friendly, read by the Server Component).
 * Changing any filter goes back to page 1.
 */
function useUrlFilters<T extends Record<string, string | number | undefined>>(current: T) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function update(patch: Partial<Record<keyof T, string | undefined>>) {
    const next = { ...current, ...patch, page: undefined };
    startTransition(() => router.replace(`${pathname}${buildQuery(next)}`, { scroll: false }));
  }

  return { update, pending };
}

export { useUrlFilters };
