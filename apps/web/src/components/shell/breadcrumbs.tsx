"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buildCrumbs } from "./nav-items";

function Breadcrumbs() {
  const crumbs = buildCrumbs(usePathname());
  if (crumbs.length < 2) return null;
  return (
    <nav aria-label="Ruta de navegación" className="mb-4 text-base text-ink-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <li key={crumb.href} className="flex items-center gap-1.5">
              {index > 0 && <span aria-hidden="true">/</span>}
              {isLast ? (
                <span aria-current="page" className="text-ink">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="underline-offset-4 hover:text-brand hover:underline"
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { Breadcrumbs };
