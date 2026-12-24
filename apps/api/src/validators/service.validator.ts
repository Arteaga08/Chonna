import Joi from "joi";
import { idListSchema, objectId } from "./common.validator.js";

/** Reference to a registered image plus its alternative text. `null` removes the image. */
const imageRefSchema = Joi.object({
  mediaId: objectId.required().label("La imagen"),
  alt: Joi.string().trim().max(200).allow("").default("").label("El texto alternativo"),
});

const nameField = Joi.string().trim().min(2).max(80).label("El nombre");
const taglineField = Joi.string().trim().max(160).allow("").label("La frase corta");
const descriptionField = Joi.string().trim().max(2000).allow("").label("La descripción");

const createServiceSchema = Joi.object({
  name: nameField.required(),
  tagline: taglineField.default(""),
  description: descriptionField.default(""),
  coverImage: imageRefSchema.allow(null).default(null).label("La imagen de portada"),
  isActive: Joi.boolean().default(true).label("El estado"),
});

const updateServiceSchema = Joi.object({
  name: nameField,
  tagline: taglineField,
  description: descriptionField,
  coverImage: imageRefSchema.allow(null).label("La imagen de portada"),
  isActive: Joi.boolean().label("El estado"),
})
  .min(1)
  .messages({ "object.min": "Envía al menos un cambio" });

const reorderServicesSchema = idListSchema(100);

export { imageRefSchema, createServiceSchema, updateServiceSchema, reorderServicesSchema };
