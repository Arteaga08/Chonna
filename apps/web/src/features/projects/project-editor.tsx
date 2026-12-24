"use client";

import { ImageFolder, type AdminProject } from "@chonna/shared";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { SilentFieldErrors, TextArea, TextInput } from "@/components/ui/field";
import { Toggle } from "@/components/ui/toggle";
import { GuardedLink, useReportDirty } from "@/components/shell/navigation-guard";
import { useBeforeUnload } from "@/hooks/use-before-unload";
import { UNCHANGED, type ImageChange } from "@/features/media/image-change";
import { ImageField } from "@/features/media/image-field";
import { coverAlt, logoAlt } from "@/lib/media-alt";
import { ErrorSummary } from "./error-summary";
import { MetricsEditor } from "./metrics-editor";
import { emptyProjectFormValues, isProjectDirty, projectToFormValues } from "./project-form";
import {
  buildProjectPayload,
  dropMetricRowErrors,
  remapMetricErrors,
  sentMetricIndexes,
  parseYear,
  type ProjectFormValues,
  type ProjectPayload,
} from "./project-payload";

interface ServiceOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface ProjectEditorProps {
  /** Without `project` the editor creates one. */
  project?: AdminProject | undefined;
  services: readonly ServiceOption[];
  fieldErrors: Record<string, string>;
  formError?: string | undefined;
  /** The project changed on the server while it was being edited. */
  conflict: boolean;
  saving: boolean;
  /** A gallery or status call is in flight: saving waits so the responses cannot overwrite each other. */
  blocked?: boolean;
  /** Resolves with the saved project (the editor then takes it as its new baseline) or nothing on failure. */
  onSubmit: (payload: ProjectPayload) => Promise<AdminProject | undefined>;
  onDirtyChange: (dirty: boolean) => void;
  onReloadLatest: () => void;
}

const YEAR_ERROR = "Escribe un año de cuatro dígitos, por ejemplo 2025";

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      tabIndex={-1}
      className="scroll-mt-24 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id={headingId} className="font-display text-2xl text-ink">
        {title}
      </h2>
      <p className="mb-5 mt-1 text-lg text-ink-muted">{description}</p>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

function ProjectEditor({
  project,
  services,
  fieldErrors,
  formError,
  conflict,
  saving,
  blocked = false,
  onSubmit,
  onDirtyChange,
  onReloadLatest,
}: ProjectEditorProps) {
  const baseline = project ? projectToFormValues(project) : emptyProjectFormValues();
  const [values, setValues] = useState<ProjectFormValues>(baseline);
  const [cover, setCover] = useState<ImageChange>(UNCHANGED);
  const [logo, setLogo] = useState<ImageChange>(UNCHANGED);
  const [yearError, setYearError] = useState<string>();
  const [yearAttempt, setYearAttempt] = useState(0);
  const [metricsEdited, setMetricsEdited] = useState(false);
  const [sentMetrics, setSentMetrics] = useState<number[]>([]);

  const dirty = isProjectDirty(baseline, values, cover.kind, logo.kind);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useBeforeUnload(dirty);
  useReportDirty(dirty);

  function set<K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  const serviceOptions = services.map((service) => ({
    value: service.id,
    label: service.isActive ? service.name : `${service.name} (oculto)`,
  }));
  // The API numbers metrics by the rows it received (blank rows are not sent); show them on the right row.
  const apiErrors =
    sentMetrics.length > 0 ? remapMetricErrors(fieldErrors, sentMetrics) : fieldErrors;
  const submitted = yearError ? { ...apiErrors, year: yearError } : apiErrors;
  // Adding or removing a row makes the row numbers of the last answer stale: hide them until the next save.
  const errors = metricsEdited ? dropMetricRowErrors(submitted) : submitted;
  // New answer from the server (or a new bad year) → the summary takes focus, even with the same errors.
  const focusKey = useMemo(() => ({}), [fieldErrors, yearAttempt]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (parseYear(values.year) === "invalid") {
      setYearError(YEAR_ERROR);
      setYearAttempt((count) => count + 1);
      return;
    }
    setYearError(undefined);
    setMetricsEdited(false);
    setSentMetrics(sentMetricIndexes(values.metrics));
    const saved = await onSubmit(buildProjectPayload(values, cover, logo));
    if (saved) {
      setValues(projectToFormValues(saved));
      setCover(UNCHANGED);
      setLogo(UNCHANGED);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-6">
      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning bg-warning-soft p-4 text-warning"
        >
          <p className="text-lg">{formError}</p>
          <Button variant="secondary" size="sm" onClick={onReloadLatest}>
            Ver la versión actual
          </Button>
        </div>
      )}
      <ErrorSummary errors={errors} title="Revisa estos campos" focusKey={focusKey} />
      <SilentFieldErrors>
        <Section
          id="datos"
          title="Datos"
          description="Lo básico: cómo se llama el proyecto, para quién fue y qué servicios incluyó."
        >
          <TextInput
            label="Título"
            name="title"
            placeholder="Campaña de verano para Tacos Don Pepe"
            value={values.title}
            onChange={(event) => set("title", event.target.value)}
            error={errors.title}
            maxLength={140}
            required
          />
          <Combobox
            multiple
            label="Servicios"
            placeholder="Producción de video"
            options={serviceOptions}
            value={values.services}
            onChange={(next) => set("services", next)}
            error={errors.services}
            helper="Los servicios ocultos se pueden usar, pero no se verán en el sitio."
          />
          <TextInput
            label="Cliente"
            name="client"
            placeholder="Tacos Don Pepe"
            value={values.clientName}
            onChange={(event) => set("clientName", event.target.value)}
            error={errors["client.name"]}
            maxLength={120}
          />
          <TextInput
            label="Año"
            name="year"
            inputMode="numeric"
            placeholder="2025"
            value={values.year}
            onChange={(event) => {
              set("year", event.target.value);
              setYearError(undefined);
            }}
            error={errors.year}
            maxLength={4}
            fieldClassName="max-w-40"
          />
          <TextInput
            label="Enlace externo"
            name="externalUrl"
            type="url"
            placeholder="https://www.instagram.com/tacosdonpepe"
            helper="Opcional. Debe empezar con https://"
            value={values.externalUrl}
            onChange={(event) => set("externalUrl", event.target.value)}
            error={errors.externalUrl}
          />
          <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-raised p-4">
            <div>
              <p className="text-lg font-medium">Destacado</p>
              <p className="text-base text-ink-muted">
                Los proyectos destacados aparecen primero en el sitio.
              </p>
            </div>
            <Toggle
              label="Destacado"
              checked={values.featured}
              onChange={(next) => set("featured", next)}
            />
          </div>
        </Section>

        <Section id="caso" title="Caso" description="La historia del proyecto, en pocas palabras.">
          <TextArea
            label="Resumen"
            name="summary"
            placeholder="Videos con creadores locales que llenaron el restaurante en temporada baja."
            helper="Aparece en la tarjeta del proyecto. Máximo 300 caracteres."
            value={values.summary}
            onChange={(event) => set("summary", event.target.value)}
            error={errors.summary}
            maxLength={300}
            className="min-h-24"
          />
          <TextArea
            label="El reto"
            name="challenge"
            placeholder="Don Pepe quería más mesas ocupadas entre semana sin gastar en anuncios caros…"
            value={values.challenge}
            onChange={(event) => set("challenge", event.target.value)}
            error={errors.challenge}
            maxLength={4000}
          />
          <TextArea
            label="La solución"
            name="solution"
            placeholder="Armamos una serie de ocho videos con clientes reales probando el menú…"
            value={values.solution}
            onChange={(event) => set("solution", event.target.value)}
            error={errors.solution}
            maxLength={4000}
          />
          <TextArea
            label="Los resultados"
            name="results"
            placeholder="En tres meses las reservaciones entre semana subieron casi al doble…"
            value={values.results}
            onChange={(event) => set("results", event.target.value)}
            error={errors.results}
            maxLength={4000}
          />
        </Section>

        <Section
          id="metricas"
          title="Métricas"
          description="Cifras cortas que se muestran junto al caso. Hasta 6."
        >
          <MetricsEditor
            metrics={values.metrics}
            onChange={(next) => {
              if (next.length !== values.metrics.length) setMetricsEdited(true);
              set("metrics", next);
            }}
            errors={errors}
          />
        </Section>

        <Section
          id="imagenes"
          title="Imágenes"
          description="La portada es lo primero que se ve del proyecto. Puede ser una imagen o un video."
        >
          <ImageField
            label="Portada"
            folder={ImageFolder.PROJECTS}
            existing={project?.cover ?? null}
            change={cover}
            onChange={setCover}
            allowVideo
            hint="Horizontal, de preferencia 1600 × 1000 px. JPG, PNG o WEBP de hasta 10 MB."
            error={errors.cover ?? errors["cover.mediaId"]}
            altError={errors["cover.alt"]}
            altFallbackLabel="el título"
            altFallback={coverAlt(null, values.title)}
          />
          <ImageField
            label="Logo del cliente"
            folder={ImageFolder.CLIENTS}
            existing={project?.client.logo ?? null}
            change={logo}
            onChange={setLogo}
            hint="Opcional. De preferencia con fondo transparente (PNG o WEBP)."
            error={errors["client.logo"] ?? errors["client.logo.mediaId"]}
            altError={errors["client.logo.alt"]}
            altFallbackLabel="el nombre del cliente"
            altFallback={logoAlt(null, values.clientName)}
          />
        </Section>
      </SilentFieldErrors>

      {formError && !conflict && (
        <p
          role={Object.keys(errors).length > 0 ? undefined : "alert"}
          className="text-base text-danger"
        >
          {formError}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {dirty && <p className="mr-auto text-base text-ink-muted">Tienes cambios sin guardar.</p>}
        <GuardedLink
          href="/admin/projects"
          className="inline-flex h-11 items-center rounded-lg bg-danger px-4 text-lg font-medium text-white hover:brightness-90"
        >
          Cancelar
        </GuardedLink>
        <Button type="submit" loading={saving} disabled={blocked || (project ? !dirty : false)}>
          {project ? "Guardar cambios" : "Crear proyecto"}
        </Button>
      </div>
    </form>
  );
}

export { ProjectEditor };
export type { ServiceOption, ProjectEditorProps };
