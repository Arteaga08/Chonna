import type { AdminProject } from "@chonna/shared";
import { describe, expect, it } from "vitest";
import { emptyProjectFormValues, isProjectDirty, projectToFormValues } from "./project-form";

const project = {
  id: "a".repeat(24),
  title: "Tacos &lt;Don Pepe&gt;",
  services: [{ id: "b".repeat(24), name: "UGC", slug: "ugc" }],
  client: { name: "Don Pepe", logo: null },
  year: 2025,
  summary: "Resumen",
  challenge: "",
  solution: "",
  results: "",
  metrics: [{ label: "Alcance", value: "120 mil" }],
  externalUrl: null,
  featured: true,
} as unknown as AdminProject;

describe("projectToFormValues", () => {
  it("restores the characters the API escaped and turns nulls into empty strings", () => {
    const values = projectToFormValues(project);
    expect(values.title).toBe("Tacos <Don Pepe>");
    expect(values.year).toBe("2025");
    expect(values.externalUrl).toBe("");
    expect(values.services).toEqual(["b".repeat(24)]);
  });

  it("starts empty for a new project", () => {
    expect(emptyProjectFormValues().title).toBe("");
    expect(emptyProjectFormValues().metrics).toEqual([]);
  });
});

describe("isProjectDirty", () => {
  const base = projectToFormValues(project);
  it("is clean when nothing changed", () => {
    expect(isProjectDirty(base, base, "unchanged", "unchanged")).toBe(false);
  });
  it("detects a text, list or toggle change", () => {
    expect(isProjectDirty(base, { ...base, title: "Otro" }, "unchanged", "unchanged")).toBe(true);
    expect(isProjectDirty(base, { ...base, metrics: [] }, "unchanged", "unchanged")).toBe(true);
    expect(isProjectDirty(base, { ...base, featured: false }, "unchanged", "unchanged")).toBe(true);
  });
  it("ignores whitespace around text, because the API trims it", () => {
    expect(
      isProjectDirty(base, { ...base, title: "  Tacos <Don Pepe> " }, "unchanged", "unchanged"),
    ).toBe(false);
  });
  it("is dirty when the cover or the logo changed", () => {
    expect(isProjectDirty(base, base, "new", "unchanged")).toBe(true);
    expect(isProjectDirty(base, base, "unchanged", "removed")).toBe(true);
  });
});
