import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/lib/client/api";
import { classifyProjectFailure, summarizeFieldErrors } from "./project-errors";

function failure(partial: Partial<ApiFailure>): ApiFailure {
  return {
    ok: false,
    status: 400,
    code: undefined,
    errors: undefined,
    message: undefined,
    ...partial,
  };
}

describe("summarizeFieldErrors", () => {
  it("groups the errors by editor section, in page order", () => {
    const items = summarizeFieldErrors({
      cover: "Agrega una portada",
      title: "Agrega un título",
      "metrics.0.value": "Falta el valor",
      summary: "Agrega un resumen",
    });
    expect(items.map((item) => item.section)).toEqual(["datos", "caso", "metricas", "imagenes"]);
    expect(items[0]).toMatchObject({ key: "title", message: "Agrega un título", href: "#datos" });
  });
  it("is empty without errors", () => {
    expect(summarizeFieldErrors(undefined)).toEqual([]);
  });
});

describe("classifyProjectFailure", () => {
  it("maps PROJECT_NOT_PUBLISHABLE to its fields", () => {
    const result = classifyProjectFailure(
      failure({ status: 422, code: "PROJECT_NOT_PUBLISHABLE", errors: { year: "Agrega el año" } }),
      "status",
    );
    expect(result.kind).toBe("validation");
    expect(result.fieldErrors).toEqual({ year: "Agrega el año" });
    expect(result.message).toMatch(/Faltan datos/);
  });
  it("detects the edit conflict as 'changed while you were editing'", () => {
    const result = classifyProjectFailure(
      failure({ status: 409, code: "INVALID_STATUS_TRANSITION" }),
      "save",
    );
    expect(result.kind).toBe("conflict");
    expect(result.message).toBe(
      "Este proyecto cambió mientras lo editabas. Tus cambios siguen aquí.",
    );
  });
  it("treats a 409 on a status action as a stale view", () => {
    expect(
      classifyProjectFailure(failure({ status: 409, code: "INVALID_STATUS_TRANSITION" }), "status")
        .kind,
    ).toBe("stale");
  });
  it("never shows a raw server message on a 5xx", () => {
    const result = classifyProjectFailure(
      failure({ status: 500, message: "MongoServerError: boom" }),
    );
    expect(result.kind).toBe("error");
    expect(result.message).toBe("No pudimos guardar los cambios, intenta de nuevo");
  });
});

describe("editing a published project", () => {
  it("explains that a live case cannot be left incomplete when saving", () => {
    const result = classifyProjectFailure(
      failure({ status: 422, code: "PROJECT_NOT_PUBLISHABLE", errors: { year: "Agrega el año" } }),
      "save",
    );
    expect(result.message).toBe(
      "Este proyecto ya está publicado y no puede quedar incompleto. Completa los campos marcados.",
    );
  });
});
