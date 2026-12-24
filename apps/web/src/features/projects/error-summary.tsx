"use client";

import { useEffect, useRef } from "react";
import { AlertIcon } from "@/components/ui/icons";
import { summarizeFieldErrors } from "./project-errors";

const SECTION_LABELS = {
  datos: "Datos",
  caso: "Caso",
  metricas: "Métricas",
  imagenes: "Imágenes",
} as const;

/**
 * Lists what blocks saving or publishing, each linking to the section that holds the field.
 * Takes focus when it appears so a keyboard or screen-reader user lands on it.
 */
function ErrorSummary({
  errors,
  title,
  focusKey,
}: {
  errors: Record<string, string>;
  title: string;
  /** Changes on every attempt (save, publish), so the summary takes focus again even when the errors are the same. */
  focusKey: unknown;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const items = summarizeFieldErrors(errors);
  const signature = items.map((item) => item.key).join("|");

  useEffect(() => {
    if (signature) ref.current?.focus();
  }, [signature, focusKey]);

  /** A bare `#anchor` leaves focus where it was: move it into the section so the keyboard follows. */
  function goToSection(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    const target = document.getElementById(href.replace(/^#/, ""));
    if (!target) return;
    event.preventDefault();
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus();
    target.scrollIntoView?.({ block: "start" });
  }

  if (items.length === 0) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-xl border border-danger bg-danger-soft p-4 text-danger"
    >
      <p className="flex items-center gap-2 text-lg font-medium">
        <AlertIcon width={20} height={20} />
        {title}
      </p>
      <ul className="mt-2 flex flex-col gap-1 text-base">
        {items.map((item) => (
          <li key={item.key}>
            <a
              href={item.href}
              onClick={(event) => goToSection(event, item.href)}
              className="underline underline-offset-4"
            >
              {SECTION_LABELS[item.section]}
            </a>
            : {item.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export { ErrorSummary };
