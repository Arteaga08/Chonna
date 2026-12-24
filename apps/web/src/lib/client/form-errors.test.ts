import { describe, expect, it } from "vitest";
import type { ApiFailure } from "./api";
import { GENERIC_SAVE_ERROR, toFormErrors } from "./form-errors";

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

describe("toFormErrors", () => {
  it("keeps per-field errors as they are, including nested keys", () => {
    const { fieldErrors, formError } = toFormErrors(
      failure({
        code: "PROJECT_NOT_PUBLISHABLE",
        status: 422,
        errors: { title: "Falta el título", "cover.alt": "Describe la imagen" },
      }),
    );
    expect(fieldErrors).toEqual({ title: "Falta el título", "cover.alt": "Describe la imagen" });
    expect(formError).toBe("Faltan datos para publicar este caso. Revisa los campos marcados.");
  });

  it("uses a friendly message per known code", () => {
    expect(toFormErrors(failure({ status: 409, code: "SERVICE_IN_USE" })).formError).toMatch(
      /en uso/i,
    );
    expect(toFormErrors(failure({ status: 409, code: "ORDER_MISMATCH" })).formError).toMatch(
      /cambió/i,
    );
    expect(toFormErrors(failure({ status: 409, code: "GALLERY_FULL" })).formError).toMatch(/30/);
    expect(toFormErrors(failure({ status: 401, code: "INVALID_CREDENTIALS" })).formError).toMatch(
      /correo|contraseña/i,
    );
  });

  it("falls back to the API message for a 4xx without a known code", () => {
    expect(
      toFormErrors(failure({ status: 409, message: "Ya existe un registro con ese slug" }))
        .formError,
    ).toBe("Ya existe un registro con ese slug");
  });

  it("never shows the raw message of a 5xx", () => {
    const { formError } = toFormErrors(
      failure({ status: 500, message: "MongoServerError: E11000 at 10.0.0.1" }),
    );
    expect(formError).toBe(GENERIC_SAVE_ERROR);
  });

  it("uses a generic message for network failures and bad gateways", () => {
    expect(toFormErrors(failure({ status: 0 })).formError).toBe(GENERIC_SAVE_ERROR);
    expect(toFormErrors(failure({ status: 502, message: "No pudimos conectar" })).formError).toBe(
      GENERIC_SAVE_ERROR,
    );
  });

  it("explains rate limiting in plain words", () => {
    expect(toFormErrors(failure({ status: 429, code: "RATE_LIMITED" })).formError).toMatch(
      /espera/i,
    );
  });

  it("does not leak an English or technical 4xx message", () => {
    const { formError } = toFormErrors(
      failure({ status: 400, message: "ValidationError: x is required" }),
    );
    expect(formError).toBe(GENERIC_SAVE_ERROR);
  });
});
