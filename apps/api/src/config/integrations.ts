import { env } from "./env.js";
import { logger } from "./logger.js";

/**
 * Startup warning for every optional channel that is not configured. It is the only place where a
 * deploy without alerts becomes visible, so it runs in every environment, production included.
 */
function warnMissingIntegrations(): void {
  if (!env.telegramBotToken || !env.telegramChatId) {
    logger.warn("Telegram no configurado: los avisos de leads solo quedarán en el log");
  }
  if (!env.resendApiKey || env.adminAlertEmails.length === 0) {
    logger.warn("Correo de avisos no configurado: los avisos de leads no se enviarán por correo");
  }
  if (!env.webRevalidateUrl || !env.revalidateSecret) {
    logger.warn("Revalidación del web no configurada: el sitio no se actualizará al editar");
  }
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    logger.warn("Cloudinary no configurado: la subida de medios responderá 503");
  }
}

export { warnMissingIntegrations };
