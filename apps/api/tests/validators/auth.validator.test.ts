import { describe, expect, it } from "vitest";
import {
  adminSeedSchema,
  loginSchema,
  twoFactorCodeSchema,
} from "../../src/validators/auth.validator.js";

import { joiValidationOptions as options } from "../../src/validators/joi-messages.js";

describe("loginSchema", () => {
  it("normalizes the email and keeps the password untouched", () => {
    const { value, error } = loginSchema.validate(
      { email: "  Ana@Chonna.MX ", password: " pass ", extra: 1 },
      options,
    );
    expect(error).toBeUndefined();
    expect(value).toEqual({ email: "ana@chonna.mx", password: " pass " });
  });

  it("caps the password at 72 bytes and requires both fields", () => {
    expect(
      loginSchema.validate({ email: "a@b.mx", password: "x".repeat(73) }, options).error,
    ).toBeDefined();
    const missing = loginSchema.validate({}, options);
    expect(missing.error?.details.map((d) => d.message)).toEqual([
      "El correo es obligatorio",
      "La contraseña es obligatoria",
    ]);
  });

  it("rejects a malformed or too long email", () => {
    expect(loginSchema.validate({ email: "nope", password: "x" }, options).error?.message).toBe(
      "Ese correo no parece válido",
    );
    expect(
      loginSchema.validate({ email: `${"a".repeat(250)}@b.mx`, password: "x" }, options).error,
    ).toBeDefined();
  });
});

describe("twoFactorCodeSchema", () => {
  it("accepts exactly 6 digits and strips spaces", () => {
    expect(twoFactorCodeSchema.validate({ code: "123 456" }, options).value).toEqual({
      code: "123456",
    });
    expect(twoFactorCodeSchema.validate({ code: "12345" }, options).error?.message).toBe(
      "El código debe tener 6 dígitos",
    );
    expect(twoFactorCodeSchema.validate({ code: "12345a" }, options).error).toBeDefined();
    expect(twoFactorCodeSchema.validate({}, options).error?.message).toBe(
      "El código es obligatorio",
    );
  });
});

describe("adminSeedSchema password policy", () => {
  const ok = {
    email: "ana@chonna.mx",
    password: "una frase larga y segura",
    firstName: "Ana",
    paternalLastName: "López",
    maternalLastName: "Ruiz",
  };

  it("accepts 12+ chars with no composition rules", () => {
    expect(
      adminSeedSchema.validate({ ...ok, password: "aaaaaaaaaaaa" }, options).error,
    ).toBeUndefined();
  });

  it("rejects shorter than 12", () => {
    expect(adminSeedSchema.validate({ ...ok, password: "corta-123" }, options).error?.message).toBe(
      "La contraseña debe tener al menos 12 caracteres",
    );
  });

  it("rejects more than 72 bytes (bcrypt limit), counting multibyte chars", () => {
    expect(
      adminSeedSchema.validate({ ...ok, password: "ñ".repeat(37) }, options).error,
    ).toBeDefined();
    expect(
      adminSeedSchema.validate({ ...ok, password: "ñ".repeat(36) }, options).error,
    ).toBeUndefined();
  });

  it("rejects a password containing the email local part", () => {
    const { error } = adminSeedSchema.validate({ ...ok, password: "mi-ana-secreta-1" }, options);
    expect(error?.message).toBe("La contraseña no puede contener tu correo");
  });

  it("requires the three-part name", () => {
    const { error } = adminSeedSchema.validate({ ...ok, maternalLastName: undefined }, options);
    expect(error?.message).toBe("El apellido materno es obligatorio");
  });
});
