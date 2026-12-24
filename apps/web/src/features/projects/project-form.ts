import type { AdminProject } from "@chonna/shared";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import type { ProjectFormValues } from "./project-payload";

function emptyProjectFormValues(): ProjectFormValues {
  return {
    title: "",
    services: [],
    clientName: "",
    year: "",
    summary: "",
    challenge: "",
    solution: "",
    results: "",
    metrics: [],
    externalUrl: "",
    featured: false,
  };
}

/** The API escapes `<` and `>`; the form shows what the person typed, and re-sending it escapes it once. */
function projectToFormValues(project: AdminProject): ProjectFormValues {
  return {
    title: decodeXssEntities(project.title),
    services: project.services.map((service) => service.id),
    clientName: decodeXssEntities(project.client.name),
    year: project.year === null ? "" : String(project.year),
    summary: decodeXssEntities(project.summary),
    challenge: decodeXssEntities(project.challenge),
    solution: decodeXssEntities(project.solution),
    results: decodeXssEntities(project.results),
    metrics: project.metrics.map((metric) => ({
      label: decodeXssEntities(metric.label),
      value: decodeXssEntities(metric.value),
    })),
    externalUrl: project.externalUrl ?? "",
    featured: project.featured,
  };
}

function normalize(values: ProjectFormValues): ProjectFormValues {
  return {
    ...values,
    title: values.title.trim(),
    clientName: values.clientName.trim(),
    year: values.year.trim(),
    summary: values.summary.trim(),
    challenge: values.challenge.trim(),
    solution: values.solution.trim(),
    results: values.results.trim(),
    externalUrl: values.externalUrl.trim(),
    metrics: values.metrics.map((metric) => ({
      label: metric.label.trim(),
      value: metric.value.trim(),
    })),
  };
}

/** True when the form differs from what is saved. Text is compared trimmed, as the API stores it. */
function isProjectDirty(
  baseline: ProjectFormValues,
  current: ProjectFormValues,
  cover: string,
  logo: string,
): boolean {
  if (cover !== "unchanged" || logo !== "unchanged") return true;
  return JSON.stringify(normalize(baseline)) !== JSON.stringify(normalize(current));
}

export { emptyProjectFormValues, projectToFormValues, isProjectDirty };
