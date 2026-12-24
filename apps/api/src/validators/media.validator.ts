import Joi from "joi";
import { ImageFolder } from "@chonna/shared";

const uploadImageSchema = Joi.object({
  folder: Joi.string()
    .valid(...Object.values(ImageFolder))
    .required()
    .label("La carpeta")
    .messages({ "any.only": "La carpeta debe ser servicios, proyectos o clientes" }),
});

const registerVideoSchema = Joi.object({
  publicId: Joi.string()
    .trim()
    .max(300)
    .pattern(/^[A-Za-z0-9_\-/]+$/)
    .required()
    .label("El video"),
});

export { uploadImageSchema, registerVideoSchema };
