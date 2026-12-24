import Joi from "joi";

/**
 * Auth input schemas. The password policy (>=12 chars, <=72 bytes, no composition rules, must not
 * contain the email local part) is enforced only where a password is SET (the seed script); login
 * only caps the length so bcrypt never receives more than its 72-byte limit.
 */

const EMAIL_MAX_LENGTH = 254;
const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_BYTES = 72;
const MIN_LOCAL_PART_LENGTH = 3;

const emailField = Joi.string()
  .trim()
  .lowercase()
  .max(EMAIL_MAX_LENGTH)
  .email({ tlds: { allow: false } })
  .required()
  .label("El correo")
  .messages({ "string.email": "Ese correo no parece válido" });

/** bcrypt truncates silently past 72 bytes; counting bytes (not chars) keeps accents honest. */
function withinBcryptLimit(value: string, helpers: Joi.CustomHelpers): string | Joi.ErrorReport {
  return Buffer.byteLength(value, "utf8") > PASSWORD_MAX_BYTES
    ? helpers.error("password.tooLong")
    : value;
}

const loginSchema = Joi.object({
  email: emailField,
  password: Joi.string().required().custom(withinBcryptLimit).label("La contraseña").messages({
    "any.required": "La contraseña es obligatoria",
    "string.empty": "La contraseña es obligatoria",
    "password.tooLong": "La contraseña es demasiado larga",
  }),
});

/** Spaces are stripped so "123 456" (as many authenticator apps display it) works. */
const twoFactorCodeSchema = Joi.object({
  code: Joi.string()
    .replace(/\s+/g, "")
    .pattern(/^\d{6}$/)
    .required()
    .label("El código")
    .messages({
      "any.required": "El código es obligatorio",
      "string.empty": "El código es obligatorio",
      "string.pattern.base": "El código debe tener 6 dígitos",
    }),
});

function nameField(label: string) {
  return Joi.string().trim().min(1).max(80).required().label(label);
}

/** Input of the seed script: the three-part name plus the password policy. */
const adminSeedSchema = Joi.object({
  email: emailField,
  password: Joi.string()
    .min(PASSWORD_MIN_LENGTH)
    .required()
    .custom((value: string, helpers) => {
      const tooLong = withinBcryptLimit(value, helpers);
      if (typeof tooLong !== "string") return tooLong;
      const email = (helpers.state.ancestors[0] as { email?: string } | undefined)?.email ?? "";
      const localPart = email.split("@")[0]?.toLowerCase() ?? "";
      if (localPart.length >= MIN_LOCAL_PART_LENGTH && value.toLowerCase().includes(localPart)) {
        return helpers.error("password.containsEmail");
      }
      return value;
    })
    .label("La contraseña")
    .messages({
      "string.min": `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      "password.tooLong": `La contraseña no puede pasar de ${PASSWORD_MAX_BYTES} bytes`,
      "password.containsEmail": "La contraseña no puede contener tu correo",
    }),
  firstName: nameField("El nombre"),
  paternalLastName: nameField("El apellido paterno"),
  maternalLastName: nameField("El apellido materno"),
});

export {
  loginSchema,
  twoFactorCodeSchema,
  adminSeedSchema,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_BYTES,
};
