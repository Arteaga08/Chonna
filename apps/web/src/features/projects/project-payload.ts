import {
  imageChangeToPayload,
  type ImageChange,
  type ImagePayload,
} from "@/features/media/image-change";

interface MetricValue {
  label: string;
  value: string;
}

interface ProjectFormValues {
  title: string;
  services: string[];
  clientName: string;
  year: string;
  summary: string;
  challenge: string;
  solution: string;
  results: string;
  metrics: MetricValue[];
  externalUrl: string;
  featured: boolean;
}

interface ProjectPayload {
  title: string;
  services: string[];
  client: { name: string; logo?: ImagePayload | null };
  year: number | null;
  summary: string;
  challenge: string;
  solution: string;
  results: string;
  metrics: MetricValue[];
  externalUrl: string | null;
  featured: boolean;
  cover?: ImagePayload | null;
}

const MIN_YEAR = 1990;
const MAX_YEAR = 2100;

/** "" -> null (no year yet); a valid year -> number; anything else is "invalid" (shown inline). */
function parseYear(value: string): number | null | "invalid" {
  const text = value.trim();
  if (text === "") return null;
  if (!/^\d{4}$/.test(text)) return "invalid";
  const year = Number(text);
  return year >= MIN_YEAR && year <= MAX_YEAR ? year : "invalid";
}

function buildProjectPayload(
  values: ProjectFormValues,
  cover: ImageChange,
  logo: ImageChange,
): ProjectPayload {
  const year = parseYear(values.year);
  const url = values.externalUrl.trim();
  const logoPayload = imageChangeToPayload(logo);
  const coverPayload = imageChangeToPayload(cover);

  const payload: ProjectPayload = {
    title: values.title.trim(),
    services: values.services,
    client: {
      name: values.clientName.trim(),
      ...(logoPayload !== undefined ? { logo: logoPayload } : {}),
    },
    year: year === "invalid" ? null : year,
    summary: values.summary.trim(),
    challenge: values.challenge.trim(),
    solution: values.solution.trim(),
    results: values.results.trim(),
    metrics: values.metrics
      .map((metric) => ({ label: metric.label.trim(), value: metric.value.trim() }))
      .filter((metric) => metric.label !== "" || metric.value !== ""),
    externalUrl: url === "" ? null : url,
    featured: values.featured,
  };
  if (coverPayload !== undefined) payload.cover = coverPayload;
  return payload;
}

type SectionId = "datos" | "caso" | "metricas" | "imagenes";

/** Which editor section holds the field an API error key refers to (for the error summary links). */
function mapFieldToSection(key: string): SectionId {
  if (key === "summary" || key === "challenge" || key === "solution" || key === "results")
    return "caso";
  if (key.startsWith("metrics")) return "metricas";
  if (key.startsWith("cover") || key.startsWith("client.logo")) return "imagenes";
  return "datos";
}

/** Indexes (as shown on screen) of the metric rows that are sent: fully empty rows are dropped. */
function sentMetricIndexes(metrics: readonly MetricValue[]): number[] {
  return metrics.flatMap((metric, index) =>
    metric.label.trim() !== "" || metric.value.trim() !== "" ? [index] : [],
  );
}

/** The API numbers metrics by what it received; this moves those errors back onto the rows on screen. */
function remapMetricErrors(
  errors: Record<string, string>,
  sent: readonly number[],
): Record<string, string> {
  const remapped: Record<string, string> = {};
  for (const [key, message] of Object.entries(errors)) {
    const match = /^metrics\.(\d+)\.(.+)$/.exec(key);
    const uiIndex = match ? sent[Number(match[1])] : undefined;
    remapped[match && uiIndex !== undefined ? `metrics.${uiIndex}.${match[2]}` : key] = message;
  }
  return remapped;
}

/**
 * Errors keyed by metric row (`metrics.2.label`) point at positions that stop meaning anything once a
 * row is added or removed, so they are dropped until the next save brings fresh ones.
 */
function dropMetricRowErrors(errors: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).filter(([key]) => !/^metrics\.\d+\./.test(key)));
}

export {
  buildProjectPayload,
  sentMetricIndexes,
  remapMetricErrors,
  dropMetricRowErrors,
  parseYear,
  mapFieldToSection,
};
export type { ProjectFormValues, ProjectPayload, MetricValue, SectionId };
