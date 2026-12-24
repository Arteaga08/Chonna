import { describe, expect, it } from "vitest";
import { buildProjectPayload, mapFieldToSection, parseYear, type ProjectFormValues } from "./project-payload";

const values: ProjectFormValues = {
  title: " Campaña de lanzamiento ",
  services: ["s1", "s2"],
  clientName: " Taquería Lupita ",
  year: "2026",
  summary: " Resumen ",
  challenge: "Reto",
  solution: "Solución",
  results: "Resultados",
  metrics: [{ label: " Alcance ", value: " 120 mil " }, { label: "", value: "" }],
  externalUrl: " https://lupita.mx ",
  featured: true,
};

describe("parseYear", () => {
  it("parses a valid year, empty as null and rejects the rest", () => {
    expect(parseYear("2026")).toBe(2026);
    expect(parseYear(" 2026 ")).toBe(2026);
    expect(parseYear("")).toBeNull();
    expect(parseYear("20x6")).toBe("invalid");
    expect(parseYear("1989")).toBe("invalid");
    expect(parseYear("2101")).toBe("invalid");
    expect(parseYear("2026.5")).toBe("invalid");
  });
});

describe("buildProjectPayload", () => {
  it("trims text, drops blank metric rows and turns an empty url into null", () => {
    const payload = buildProjectPayload(values, { kind: "unchanged" }, { kind: "unchanged" });
    expect(payload).toMatchObject({
      title: "Campaña de lanzamiento",
      services: ["s1", "s2"],
      client: { name: "Taquería Lupita" },
      year: 2026,
      summary: "Resumen",
      metrics: [{ label: "Alcance", value: "120 mil" }],
      externalUrl: "https://lupita.mx",
      featured: true,
    });
    expect(buildProjectPayload({ ...values, externalUrl: "  " }, { kind: "unchanged" }, { kind: "unchanged" }).externalUrl).toBeNull();
  });

  it("leaves cover and logo out when unchanged, and nests the logo under client", () => {
    const unchanged = buildProjectPayload(values, { kind: "unchanged" }, { kind: "unchanged" });
    expect("cover" in unchanged).toBe(false);
    expect("logo" in (unchanged.client ?? {})).toBe(false);

    const changed = buildProjectPayload(values, { kind: "new", mediaId: "m1", alt: " Portada ", previewUrl: "u", resourceType: "video" }, { kind: "removed" });
    expect(changed.cover).toEqual({ mediaId: "m1", alt: "Portada" });
    expect(changed.client?.logo).toBeNull();
  });
});

describe("mapFieldToSection", () => {
  it("points each API error key to the section that holds the field", () => {
    expect(mapFieldToSection("title")).toBe("datos");
    expect(mapFieldToSection("services")).toBe("datos");
    expect(mapFieldToSection("client.name")).toBe("datos");
    expect(mapFieldToSection("year")).toBe("datos");
    expect(mapFieldToSection("summary")).toBe("caso");
    expect(mapFieldToSection("metrics.0.label")).toBe("metricas");
    expect(mapFieldToSection("cover")).toBe("imagenes");
    expect(mapFieldToSection("cover.alt")).toBe("imagenes");
    expect(mapFieldToSection("client.logo.alt")).toBe("imagenes");
  });
});
