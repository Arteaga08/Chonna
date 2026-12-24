"use client";

import { Combobox } from "@/components/ui/combobox";
import { DateField } from "@/components/ui/date-field";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { cn } from "@/lib/cn";
import type { ActivityFilters } from "./filters";
import { ACTION_LABELS, MODULE_LABELS } from "./labels";

const MODULE_OPTIONS = [
  { value: "", label: "Todos los módulos" },
  ...Object.entries(MODULE_LABELS).map(([value, label]) => ({ value, label })),
];
const ACTION_OPTIONS = [
  { value: "", label: "Todas las acciones" },
  ...Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })),
];

function ActivityFiltersBar({ filters }: { filters: ActivityFilters }) {
  const { update, pending } = useUrlFilters({
    module: filters.module,
    action: filters.action,
    from: filters.from,
    to: filters.to,
  });
  return (
    <section
      aria-label="Filtros"
      className={cn(
        "mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 transition-opacity",
        pending && "opacity-70",
      )}
    >
      <Combobox
        label="Módulo"
        options={MODULE_OPTIONS}
        value={filters.module ?? ""}
        onChange={(value) => update({ module: value || undefined })}
      />
      <Combobox
        label="Acción"
        options={ACTION_OPTIONS}
        value={filters.action ?? ""}
        onChange={(value) => update({ action: value || undefined })}
      />
      <DateField
        label="Desde"
        value={filters.from ?? ""}
        onChange={(value) => update({ from: value || undefined })}
      />
      <DateField
        label="Hasta"
        value={filters.to ?? ""}
        onChange={(value) => update({ to: value || undefined })}
      />
    </section>
  );
}

export { ActivityFiltersBar };
