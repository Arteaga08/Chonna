"use client";

import { MEDIA_LIMITS } from "@chonna/shared";
import { useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { PlusIcon, TrashIcon } from "@/components/ui/icons";
import { useFocusAfterRemove } from "@/hooks/use-focus-after-remove";
import type { MetricValue } from "./project-payload";

interface MetricsEditorProps {
  metrics: readonly MetricValue[];
  onChange: (next: MetricValue[]) => void;
  /** API field errors keyed like `metrics.0.label`. */
  errors: Record<string, string>;
  disabled?: boolean;
}

/** Up to six label + value pairs ("Alcance" / "120 mil vistas"). Empty rows are dropped when saving. */
function MetricsEditor({ metrics, onChange, errors, disabled }: MetricsEditorProps) {
  const full = metrics.length >= MEDIA_LIMITS.metricsMaxItems;
  const containerRef = useRef<HTMLDivElement>(null);
  const markRemoved = useFocusAfterRemove(
    containerRef,
    "[data-remove-metric]",
    "[data-add-metric]",
    metrics.length,
  );
  // Rows keep an id of their own, so removing a middle one does not hand its state to its neighbour.
  const nextId = useRef(metrics.length);
  const [ids, setIds] = useState<number[]>(() => metrics.map((_, position) => position));

  function update(index: number, patch: Partial<MetricValue>) {
    onChange(
      metrics.map((metric, position) => (position === index ? { ...metric, ...patch } : metric)),
    );
  }

  return (
    <div ref={containerRef} className="flex flex-col gap-4">
      {metrics.length === 0 && (
        <p className="text-lg text-ink-muted">
          Aún no hay métricas. Son cifras cortas que resumen el resultado, como «Alcance: 120 mil».
        </p>
      )}
      {metrics.map((metric, index) => (
        <div
          key={ids[index] ?? `row-${index}`}
          role="group"
          aria-label={`Métrica ${index + 1}`}
          className="grid grid-cols-[1fr_auto] items-start gap-3 sm:grid-cols-[1fr_1fr_auto]"
        >
          <TextInput
            label="Nombre"
            placeholder="Alcance"
            value={metric.label}
            onChange={(event) => update(index, { label: event.target.value })}
            error={errors[`metrics.${index}.label`]}
            maxLength={60}
            disabled={disabled}
          />
          <TextInput
            label="Valor"
            placeholder="120 mil"
            value={metric.value}
            onChange={(event) => update(index, { value: event.target.value })}
            error={errors[`metrics.${index}.value`]}
            maxLength={30}
            disabled={disabled}
            fieldClassName="col-start-1 sm:col-start-auto"
          />
          <IconButton
            label={`Quitar la métrica ${index + 1}`}
            variant="danger"
            disabled={disabled}
            data-remove-metric=""
            onClick={() => {
              markRemoved(index);
              setIds((current) => current.filter((_, position) => position !== index));
              onChange(metrics.filter((_, position) => position !== index));
            }}
            className="mt-8 row-start-1 col-start-2 sm:row-start-auto sm:col-start-auto"
          >
            <TrashIcon width={18} height={18} />
          </IconButton>
        </div>
      ))}
      {errors.metrics && <p className="text-base text-danger">{errors.metrics}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || full}
          data-add-metric=""
          onClick={() => {
            setIds((current) => [...current, nextId.current++]);
            onChange([...metrics, { label: "", value: "" }]);
          }}
        >
          <PlusIcon width={16} height={16} />
          Agregar métrica
        </Button>
        <p className="text-base text-ink-muted">
          {full
            ? `Llegaste al máximo de ${MEDIA_LIMITS.metricsMaxItems} métricas.`
            : `Hasta ${MEDIA_LIMITS.metricsMaxItems}.`}
        </p>
      </div>
    </div>
  );
}

export { MetricsEditor };
