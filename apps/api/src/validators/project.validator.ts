import Joi from "joi";
import { MEDIA_LIMITS, MediaItemType, ProjectStatus } from "@chonna/shared";
import { httpsUrl, idListSchema, limitField, objectId, pageField } from "./common.validator.js";
import { imageRefSchema } from "./service.validator.js";

/**
 * Case study input. Drafts may be incomplete (only the title is required); what a published case
 * needs is checked by the publish rule in project.service, with per-field messages.
 */

const TEXT_MAX = 4000;

/** Registered media (image or video) plus optional alt text (empty → the front derives a fallback). */
const mediaRefSchema = Joi.object({
  mediaId: objectId.required().label("El archivo"),
  alt: Joi.string().trim().max(200).allow("").default("").label("El texto alternativo"),
});

const metricSchema = Joi.object({
  label: Joi.string().trim().min(1).max(60).required().label("El nombre de la métrica"),
  value: Joi.string().trim().min(1).max(30).required().label("El valor de la métrica"),
});

const fields = {
  title: Joi.string().trim().min(2).max(140).label("El título"),
  services: Joi.array()
    .items(objectId.label("El servicio"))
    .max(5)
    .unique()
    .label("Los servicios")
    .messages({
      "array.max": "Elige máximo 5 servicios",
      "array.unique": "Hay servicios repetidos",
    }),
  year: Joi.number().integer().min(1990).max(2100).allow(null).label("El año"),
  summary: Joi.string().trim().max(300).allow("").label("El resumen"),
  challenge: Joi.string().trim().max(TEXT_MAX).allow("").label("El reto"),
  solution: Joi.string().trim().max(TEXT_MAX).allow("").label("La solución"),
  results: Joi.string().trim().max(TEXT_MAX).allow("").label("Los resultados"),
  metrics: Joi.array()
    .items(metricSchema)
    .max(MEDIA_LIMITS.metricsMaxItems)
    .label("Las métricas")
    .messages({ "array.max": `Agrega máximo ${MEDIA_LIMITS.metricsMaxItems} métricas` }),
  cover: mediaRefSchema.allow(null).label("La portada"),
  externalUrl: httpsUrl.allow(null, "").label("El enlace externo"),
  featured: Joi.boolean().label("Destacado"),
};

const clientName = Joi.string().trim().max(120).allow("").label("El nombre del cliente");
const clientLogo = imageRefSchema.allow(null).label("El logo del cliente");

const createProjectSchema = Joi.object({
  ...fields,
  title: fields.title.required(),
  client: Joi.object({ name: clientName.default(""), logo: clientLogo.default(null) }).default({
    name: "",
    logo: null,
  }),
});

const updateProjectSchema = Joi.object({
  ...fields,
  client: Joi.object({ name: clientName, logo: clientLogo }).min(1),
})
  .min(1)
  .messages({ "object.min": "Envía al menos un cambio" });

const adminProjectListQuerySchema = Joi.object({
  page: pageField,
  limit: limitField(100, 20),
  status: Joi.string()
    .valid(...Object.values(ProjectStatus))
    .label("El estado"),
  service: objectId.label("El servicio"),
  featured: Joi.boolean().label("Destacado"),
  search: Joi.string().trim().max(100).allow("").label("La búsqueda"),
});

const publicProjectListQuerySchema = Joi.object({
  page: pageField,
  limit: limitField(50, 12),
  service: Joi.string()
    .trim()
    .lowercase()
    .max(120)
    .pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .label("El servicio"),
  featured: Joi.boolean().label("Destacado"),
});

const galleryItemSchema = Joi.object({
  type: Joi.string()
    .valid(...Object.values(MediaItemType))
    .required()
    .label("El tipo"),
  mediaId: Joi.when("type", {
    is: MediaItemType.LINK,
    then: Joi.forbidden(),
    otherwise: objectId.required(),
  }).label("El archivo"),
  alt: Joi.when("type", {
    is: MediaItemType.LINK,
    then: Joi.forbidden(),
    otherwise: Joi.string().trim().max(200).allow("").default(""),
  }).label("El texto alternativo"),
  url: Joi.when("type", {
    is: MediaItemType.LINK,
    then: httpsUrl.required(),
    otherwise: Joi.forbidden(),
  }).label("El enlace"),
  label: Joi.when("type", {
    is: MediaItemType.LINK,
    then: Joi.string().trim().max(120).allow("").default(""),
    otherwise: Joi.forbidden(),
  }).label("El texto del enlace"),
});

const galleryItemParamsSchema = Joi.object({
  id: objectId.required().label("El proyecto"),
  itemId: objectId.required().label("El elemento"),
});

const reorderGallerySchema = idListSchema(MEDIA_LIMITS.galleryMaxItems);

export {
  createProjectSchema,
  updateProjectSchema,
  adminProjectListQuerySchema,
  publicProjectListQuerySchema,
  galleryItemSchema,
  galleryItemParamsSchema,
  reorderGallerySchema,
};
