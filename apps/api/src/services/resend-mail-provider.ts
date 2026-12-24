import type { Resend } from "resend";
import { logger } from "../config/logger.js";
import type { MailProvider, SendEmailInput, SendEmailResult } from "./mail-provider.js";

/**
 * The only file (with mail-provider.ts) that knows about Resend. Narrow structural client type so
 * tests run without a real key. Best-effort: Resend returns `{ data, error }` for business failures
 * and may throw on network errors; both become `sent: false`, never an exception.
 */
interface ResendClientLike {
  emails: {
    send: Resend["emails"]["send"];
  };
}

function createResendMailProvider(client: ResendClientLike, fromEmail: string): MailProvider {
  return {
    async send(input: SendEmailInput): Promise<SendEmailResult> {
      try {
        const response = await client.emails.send(
          { from: fromEmail, to: input.to, subject: input.subject, html: input.html },
          input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined,
        );
        if (response.error) {
          logger.error({ reason: response.error.message }, "Resend rechazó el envío de un correo");
          return { sent: false };
        }
        return { sent: true };
      } catch (error) {
        logger.error({ err: error }, "Fallo al enviar correo vía Resend");
        return { sent: false };
      }
    },
  };
}

export { createResendMailProvider };
export type { ResendClientLike };
