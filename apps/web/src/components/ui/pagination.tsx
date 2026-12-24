import type { PaginationMeta } from "@chonna/shared";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

interface PaginationProps {
  meta: PaginationMeta;
  /** Builds the link for a page, keeping the current filters. */
  hrefFor: (page: number) => string;
}

const LINK =
  "inline-flex h-10 items-center gap-1 rounded-lg border border-line-strong bg-surface px-3 text-lg hover:bg-surface-raised";

function Pagination({ meta, hrefFor }: PaginationProps) {
  if (meta.pages <= 1) return null;
  const hasPrevious = meta.page > 1;
  const hasNext = meta.page < meta.pages;
  return (
    <nav aria-label="Paginación" className="mt-6 flex items-center justify-between gap-3">
      <p className="text-base text-ink-muted">
        Página {meta.page} de {meta.pages} · {meta.total} en total
      </p>
      <div className="flex gap-2">
        {hasPrevious ? (
          <Link href={hrefFor(meta.page - 1)} className={LINK}>
            <ChevronLeftIcon width={18} height={18} />
            Anterior
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(LINK, "opacity-50")}>
            <ChevronLeftIcon width={18} height={18} />
            Anterior
          </span>
        )}
        {hasNext ? (
          <Link href={hrefFor(meta.page + 1)} className={LINK}>
            Siguiente
            <ChevronRightIcon width={18} height={18} />
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(LINK, "opacity-50")}>
            Siguiente
            <ChevronRightIcon width={18} height={18} />
          </span>
        )}
      </div>
    </nav>
  );
}

export { Pagination };
