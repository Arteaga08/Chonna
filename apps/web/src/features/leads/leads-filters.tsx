"use client";

import { LEAD_STATUS_LABELS, type AdminService } from "@chonna/shared";
import { useRef, useState } from "react";
import { Combobox } from "@/components/ui/combobox";
import { DateField } from "@/components/ui/date-field";
import { TextInput } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { cn } from "@/lib/cn";
import type { LeadFilters } from "./filters";

const STATUS_TABS = [
  { value: "", label: "Todos" },
  ...Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];
const SORT_OPTIONS = [
  { value: "-createdAt", label: "Más recientes primero" },
  { value: "createdAt", label: "Más antiguos primero" },
];
const SEARCH_DEBOUNCE_MS = 350;

function LeadsFilters({
  filters,
  services,
}: {
  filters: LeadFilters;
  services: readonly AdminService[];
}) {
  const { update, pending } = useUrlFilters({
    status: filters.status,
    service: filters.service,
    from: filters.from,
    to: filters.to,
    search: filters.search,
    sort: filters.sort,
  });
  const [search, setSearch] = useState(filters.search ?? "");
  const timer = useRef<number>(0);
  const activeSecondary = [filters.service, filters.from, filters.to, filters.sort].filter(
    Boolean,
  ).length;
  const [showMore, setShowMore] = useState(activeSecondary > 0);

  function onSearch(value: string) {
    setSearch(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => update({ search: value.trim() || undefined }),
      SEARCH_DEBOUNCE_MS,
    );
  }

  const serviceOptions = [
    { value: "", label: "Todos los servicios" },
    ...services.map((service) => ({ value: service.id, label: service.name })),
  ];

  return (
    <section
      aria-label="Filtros"
      className={cn("mb-5 flex flex-col gap-4 transition-opacity", pending && "opacity-70")}
    >
      <Tabs
        label="Estado"
        items={STATUS_TABS}
        value={filters.status ?? ""}
        onChange={(value) => update({ status: value || undefined })}
      />
      <TextInput
        label="Buscar"
        type="search"
        name="search"
        placeholder="Ana López, ana@correo.mx o Taquería Lupita"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      <Button
        variant="secondary"
        size="sm"
        aria-expanded={showMore}
        aria-controls="more-filters"
        onClick={() => setShowMore((value) => !value)}
        className="self-start md:hidden"
      >
        {showMore
          ? "Ocultar filtros"
          : `Más filtros${activeSecondary ? ` (${activeSecondary})` : ""}`}
      </Button>
      <div
        id="more-filters"
        className={cn("gap-3 sm:grid-cols-2 lg:grid-cols-4", showMore ? "grid" : "hidden md:grid")}
      >
        <Combobox
          label="Servicio"
          options={serviceOptions}
          value={filters.service ?? ""}
          onChange={(value) => update({ service: value || undefined })}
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
        <Combobox
          label="Orden"
          options={SORT_OPTIONS}
          value={filters.sort ?? "-createdAt"}
          onChange={(value) => update({ sort: value === "-createdAt" ? undefined : value })}
        />
      </div>
    </section>
  );
}

export { LeadsFilters };
