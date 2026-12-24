"use client";

import { PROJECT_STATUS_LABELS, type AdminService } from "@chonna/shared";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { TextInput } from "@/components/ui/field";
import { Tabs } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { cn } from "@/lib/cn";
import type { ProjectFilters } from "./filters";

const STATUS_TABS = [
  { value: "", label: "Todos" },
  ...Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];
const SEARCH_DEBOUNCE_MS = 350;

function ProjectsFilters({
  filters,
  services,
}: {
  filters: ProjectFilters;
  services: readonly AdminService[];
}) {
  const { update, pending } = useUrlFilters({
    status: filters.status,
    service: filters.service,
    featured: filters.featured ? "true" : undefined,
    search: filters.search,
  });
  const [search, setSearch] = useState(filters.search ?? "");
  const [showMore, setShowMore] = useState(Boolean(filters.service || filters.featured));
  const timer = useRef<number>(0);
  const activeSecondary = [filters.service, filters.featured].filter(Boolean).length;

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
        placeholder="Campaña de lanzamiento o Taquería Lupita"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      <Button
        variant="secondary"
        size="sm"
        aria-expanded={showMore}
        aria-controls="more-project-filters"
        onClick={() => setShowMore((value) => !value)}
        className="self-start md:hidden"
      >
        {showMore
          ? "Ocultar filtros"
          : `Más filtros${activeSecondary ? ` (${activeSecondary})` : ""}`}
      </Button>
      <div
        id="more-project-filters"
        className={cn("items-end gap-4 sm:grid-cols-2", showMore ? "grid" : "hidden md:grid")}
      >
        <Combobox
          label="Servicio"
          options={serviceOptions}
          value={filters.service ?? ""}
          onChange={(value) => update({ service: value || undefined })}
        />
        <div className="flex h-11 items-center gap-3">
          <Toggle
            label="Solo destacados"
            checked={Boolean(filters.featured)}
            onChange={(checked) => update({ featured: checked ? "true" : undefined })}
          />
          <span className="text-lg">Solo destacados</span>
        </div>
      </div>
    </section>
  );
}

export { ProjectsFilters };
