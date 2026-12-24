import type { ErrorCode } from "@chonna/shared";
import type { ApiFailure } from "./api";

/**
 * Turns an API failure into what the screen shows: messages per field (from `errors`) and one
 * message for the form or action. Written the way a person would say it; 5xx and network errors
 * never expose the raw server message (BACKEND_SECURITY §11).
 */

const GENERIC_SAVE_ERROR = "No pudimos guardar los cambios, intenta de nuevo";

const ERROR_MESSAGES: Partial<Record<ErrorCode, string>> = {
  VALIDATION_FAILED: "Revisa los campos marcados.",
  INVALID_CREDENTIALS: "El correo o la contraseña no son correctos.",
  UNAUTHENTICATED: "Tu sesión terminó, inicia sesión de nuevo.",
  SESSION_EXPIRED: "Tu sesión terminó, inicia sesión de nuevo.",
  PENDING_LOGIN_MISSING: "Tu inicio de sesión ya no es válido, vuelve a empezar.",
  TWO_FACTOR_INVALID_CODE: "Ese código no es correcto. Revisa tu app e intenta de nuevo.",
  TWO_FACTOR_CODE_REUSED: "Ese código ya se usó. Espera al siguiente en tu app.",
  TWO_FACTOR_LOCKED: "Demasiados intentos. Espera unos minutos antes de intentar de nuevo.",
  RATE_LIMITED: "Demasiados intentos, espera unos minutos.",
  RESOURCE_NOT_FOUND: "Ya no encontramos este elemento. Puede que alguien más lo haya eliminado.",
  INVALID_STATUS_TRANSITION: "Ese cambio de estado ya no es posible. Actualizamos la vista.",
  PROJECT_NOT_PUBLISHABLE: "Faltan datos para publicar este caso. Revisa los campos marcados.",
  SERVICE_IN_USE:
    "Este servicio está en uso por proyectos o prospectos. Desactívalo para ocultarlo.",
  MEDIA_IN_USE: "Este archivo está en uso y no se puede borrar.",
  MEDIA_NOT_CONFIGURED: "La subida de archivos no está disponible por ahora. Avísale a soporte.",
  MEDIA_INVALID_FILE: "No pudimos leer ese archivo. Usa una imagen JPG, PNG o WEBP.",
  MEDIA_TOO_LARGE: "El archivo pesa demasiado.",
  MEDIA_VERIFICATION_FAILED: "No pudimos verificar el video. Súbelo de nuevo.",
  MEDIA_ALREADY_REGISTERED: "Ese video ya estaba registrado.",
  GALLERY_FULL: "La galería está llena (máximo 30 elementos). Quita alguno para agregar otro.",
  ORDER_MISMATCH: "La lista cambió mientras la editabas. Actualizamos la vista, intenta de nuevo.",
};

/** The API writes its 4xx messages in Spanish; anything that does not look like it is not shown. */
function looksLikeSpanishMessage(message: string): boolean {
  return (
    /[áéíóúñ¿¡]|\b(el|la|los|las|ya|no|tu|un|una|ese|esa|debe|debes|hay|falta|demasiad[oa]s?)\b/i.test(
      message,
    ) && !/error\b|exception|undefined/i.test(message)
  );
}

interface FormErrors {
  fieldErrors: Record<string, string>;
  formError: string | undefined;
}

function toFormErrors(failure: ApiFailure): FormErrors {
  const fieldErrors = failure.errors ?? {};
  const known = failure.code ? ERROR_MESSAGES[failure.code] : undefined;
  if (known) return { fieldErrors, formError: known };

  const isClientError = failure.status >= 400 && failure.status < 500;
  if (isClientError && failure.message && looksLikeSpanishMessage(failure.message)) {
    return { fieldErrors, formError: failure.message };
  }
  return { fieldErrors, formError: GENERIC_SAVE_ERROR };
}

export { toFormErrors, ERROR_MESSAGES, GENERIC_SAVE_ERROR };
export type { FormErrors };
