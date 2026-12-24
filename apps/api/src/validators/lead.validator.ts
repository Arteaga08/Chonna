import Joi from "joi";
import { LeadStatus } from "@chonna/shared";
import { dateRangeFields, limitField, objectId, pageField } from "./common.validator.js";

/**
 * POST /leads (public). `website` is the honeypot: accepted so a bot that fills it gets the same
 * answer as a person, and the service silently drops the lead.
 */
const createLeadSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required().label("El nombre"),
  email: Joi.string()
    .trim()
    .lowercase()
    .max(254)
    .email({ tlds: { allow: false } })
    .required()
    .label("El correo")
    .messages({ "string.email": "Ese correo no parece válido" }),
  phone: Joi.string()
    .trim()
    .max(30)
    .pattern(/^[+\d][\d\s()-]{6,29}$/)
    .allow("")
    .label("El teléfono")
    .messages({ "string.pattern.base": "Ese teléfono no parece válido" }),
  company: Joi.string().trim().max(120).allow("").label("La empresa"),
  service: objectId.allow("").label("El servicio"),
  message: Joi.string().trim().min(10).max(2000).required().label("El mensaje"),
  privacyAccepted: Joi.boolean().valid(true).required().label("El aviso de privacidad").messages({
    "any.only": "Debes aceptar el aviso de privacidad",
    "any.required": "Debes aceptar el aviso de privacidad",
  }),
  website: Joi.string().max(500).allow("").label("El sitio"),
});

const leadListQuerySchema = Joi.object({
  page: pageField,
  limit: limitField(100, 20),
  status: Joi.string()
    .valid(...Object.values(LeadStatus))
    .label("El estado"),
  service: objectId.label("El servicio"),
  ...dateRangeFields(),
  search: Joi.string().trim().max(100).allow("").label("La búsqueda"),
  sort: Joi.string().valid("-createdAt", "createdAt").default("-createdAt").label("El orden"),
});

const updateLeadStatusSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(LeadStatus))
    .required()
    .label("El estado")
    .messages({ "any.only": "Ese estado no existe" }),
});

export { createLeadSchema, leadListQuerySchema, updateLeadStatusSchema };
