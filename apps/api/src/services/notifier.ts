import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

/**
 * Internal operational alerts (Telegram). Fail-soft by contract (ECOMMERCE "Notificaciones"):
 * `fetch` with a 5 s timeout, plain text only (no parse_mode), and any failure is logged and never
 * thrown. Without TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID it is an honest stub: it logs that the alert
 * was NOT sent (kind only, never the content, which may hold personal data).
 */

const TELEGRAM_MAX_LENGTH = 4096;
const DEFAULT_TIMEOUT_MS = 5_000;

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

interface AdminAlert {
  /** Machine-readable category, e.g. "lead.created". */
  kind: string;
  title: string;
  body: string;
}

interface Notifier {
  notifyAdmin(alert: AdminAlert): Promise<{ sent: boolean }>;
}

interface TelegramConfig {
  botToken: string | undefined;
  chatId: string | undefined;
  fetch: FetchLike;
  timeoutMs?: number;
}

/** Error description safe to log: the bot token travels in the URL and must never reach the log. */
function describeError(error: unknown, token: string): string {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : "error desconocido";
  return message.split(token).join("[redacted]");
}

function createTelegramNotifier(config: TelegramConfig): Notifier {
  const { botToken, chatId } = config;
  if (!botToken || !chatId) {
    return {
      async notifyAdmin(alert) {
        logger.info({ kind: alert.kind }, "Aviso no enviado: Telegram no está configurado");
        return { sent: false };
      },
    };
  }

  return {
    async notifyAdmin(alert) {
      const text = `${alert.title}\n\n${alert.body}`.slice(0, TELEGRAM_MAX_LENGTH);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      try {
        const response = await config.fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
          signal: controller.signal,
        });
        if (!response.ok) {
          logger.warn({ kind: alert.kind, status: response.status }, "Telegram rechazó el aviso");
          return { sent: false };
        }
        return { sent: true };
      } catch (error) {
        logger.warn(
          { kind: alert.kind, reason: describeError(error, botToken) },
          "No se pudo enviar el aviso por Telegram",
        );
        return { sent: false };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

let testOverride: Notifier | undefined;

function __setNotifierForTests(notifier: Notifier | undefined): void {
  if (!env.isTest) throw new Error("__setNotifierForTests solo puede usarse en NODE_ENV=test");
  testOverride = notifier;
}

/** The only place that decides which notifier the app uses. */
function createNotifier(): Notifier {
  if (env.isTest && testOverride) return testOverride;
  return createTelegramNotifier({
    botToken: env.telegramBotToken,
    chatId: env.telegramChatId,
    fetch: (url, init) => fetch(url, init),
  });
}

export { createNotifier, createTelegramNotifier, __setNotifierForTests, TELEGRAM_MAX_LENGTH };
export type { Notifier, AdminAlert, TelegramConfig };
