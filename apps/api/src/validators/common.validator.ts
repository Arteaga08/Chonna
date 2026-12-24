import Joi from "joi";
import { SLUG_PATTERN } from "@chonna/shared";

/** Building blocks shared by the domain schemas. */

const objectId = Joi.string()
  .trim()
  .pattern(/^[a-f0-9]{24}$/i)
  .messages({ "string.pattern.base": "{{#label}} no es válido" });

const idParamSchema = Joi.object({ id: objectId.required().label("El identificador") });

const slugParamSchema = Joi.object({
  slug: Joi.string().trim().lowercase().max(120).pattern(SLUG_PATTERN).required().label("El slug"),
});

const httpsUrl = Joi.string()
  .trim()
  .max(500)
  .uri({ scheme: ["https"] })
  .messages({ "string.uri": "{{#label}} debe ser un enlace que empiece con https://" });

const pageField = Joi.number().integer().min(1).max(10_000).default(1).label("La página");

function limitField(max: number, defaultValue: number) {
  return Joi.number().integer().min(1).max(max).default(defaultValue).label("El límite");
}

/** Exact list of ids to reorder: unique, at least one. */
function idListSchema(max: number) {
  return Joi.object({
    ids: Joi.array()
      .items(objectId.label("Cada identificador"))
      .min(1)
      .max(max)
      .unique()
      .required()
      .label("La lista de identificadores")
      .messages({
        "array.min": "La lista no puede venir vacía",
        "array.max": "La lista tiene demasiados elementos",
        "array.unique": "La lista tiene identificadores repetidos",
        "array.base": "La lista de identificadores no es válida",
      }),
  });
}

/**
 * Date filters. A plain date (YYYY-MM-DD, what a date picker sends) is read in Mexico's time
 * (UTC−6, no daylight saving since 2022): `from` = start of that day, `to` = its last millisecond,
 * so `to=2026-06-10` includes everything created on June 10. Full ISO timestamps pass unchanged.
 */
const MEXICO_OFFSET = "-06:00";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function dayBoundary(edge: "start" | "end") {
  return Joi.string()
    .trim()
    .max(40)
    .custom((value: string, helpers) => {
      const iso = DATE_ONLY.test(value)
        ? `${value}T${edge === "start" ? "00:00:00.000" : "23:59:59.999"}${MEXICO_OFFSET}`
        : value;
      const date = new Date(iso);
      return Number.isNaN(date.getTime()) ? helpers.error("date.base") : date;
    })
    .messages({ "date.base": "{{#label}} no es una fecha válida" });
}

/** `from`/`to` pair; `to` must not be earlier than `from`. */
function dateRangeFields() {
  return {
    from: dayBoundary("start").label("La fecha inicial"),
    to: dayBoundary("end")
      .label("La fecha final")
      .custom((value: Date, helpers) => {
        const from = (helpers.state.ancestors[0] as { from?: unknown }).from;
        return from instanceof Date && value < from ? helpers.error("date.range") : value;
      })
      .messages({ "date.range": "La fecha final debe ser posterior a la inicial" }),
  };
}

export {
  dateRangeFields,
  objectId,
  idParamSchema,
  slugParamSchema,
  httpsUrl,
  pageField,
  limitField,
  idListSchema,
};
