import Joi from "joi";
import { httpsUrl } from "./common.validator.js";

/**
 * PATCH /admin/settings/contact: partial update, at least one field. `null` (or an empty string)
 * clears a field. WhatsApp is stored as digits only (country code included), ready for wa.me links.
 */
const contactSettingsSchema = Joi.object({
  whatsapp: Joi.string()
    .trim()
    .replace(/[\s()+-]/g, "")
    .pattern(/^\d{10,15}$/)
    .allow(null, "")
    .label("El WhatsApp")
    .messages({
      "string.pattern.base": "El WhatsApp debe tener entre 10 y 15 dígitos, con lada de país",
    }),
  email: Joi.string()
    .trim()
    .lowercase()
    .max(254)
    .email({ tlds: { allow: false } })
    .allow(null, "")
    .label("El correo")
    .messages({ "string.email": "Ese correo no parece válido" }),
  instagram: httpsUrl.allow(null, "").label("El enlace de Instagram"),
  tiktok: httpsUrl.allow(null, "").label("El enlace de TikTok"),
  facebook: httpsUrl.allow(null, "").label("El enlace de Facebook"),
  linkedin: httpsUrl.allow(null, "").label("El enlace de LinkedIn"),
})
  .min(1)
  .messages({ "object.min": "Envía al menos un dato de contacto para actualizar" });

export { contactSettingsSchema };
