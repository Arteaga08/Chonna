import type { ValidationOptions } from "joi";

/**
 * Spanish messages for the Joi codes we use, in plain language (UI rule: no codes or jargon).
 * Schemas give each field a `.label("El correo")` with its article; per-schema `.messages()`
 * override these when a field needs its own wording.
 */
const joiMessagesEs = {
  "any.required": "{{#label}} es obligatorio",
  "any.invalid": "{{#label}} no es válido",
  "string.base": "{{#label}} no es válido",
  "string.empty": "{{#label}} es obligatorio",
  "string.min": "{{#label}} debe tener al menos {{#limit}} caracteres",
  "string.max": "{{#label}} no puede tener más de {{#limit}} caracteres",
  "string.email": "{{#label}} no parece válido",
  "string.pattern.base": "{{#label}} no es válido",
  "number.base": "{{#label}} debe ser un número",
  "number.integer": "{{#label}} debe ser un número entero",
  "number.min": "{{#label}} debe ser al menos {{#limit}}",
  "number.max": "{{#label}} no puede ser mayor que {{#limit}}",
  "object.base": "Los datos enviados no son válidos",
} as const;

/** Single options object used by the `validate` middleware (and by tests that call schemas directly). */
const joiValidationOptions: ValidationOptions = {
  abortEarly: false,
  stripUnknown: true,
  messages: joiMessagesEs,
  errors: { wrap: { label: false } },
};

export { joiMessagesEs, joiValidationOptions };
