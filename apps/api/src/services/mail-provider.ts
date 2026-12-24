import { Resend } from "resend";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { createResendMailProvider } from "./resend-mail-provider.js";

/**
 * Narrow mail interface (`createMailer`): `resolveMailProvider` is the only mail vendor conditional
 * in the project. Sending is best-effort and never throws.
 */
interface SendEmailInput {
  to: string[];
  subject: string;
  html: string;
  /** Forwarded to the provider's Idempotency-Key when supported. */
  idempotencyKey?: string;
}

interface SendEmailResult {
  sent: boolean;
}

interface MailProvider {
  send(input: SendEmailInput): Promise<SendEmailResult>;
}

/** Test seam: "unset" tells "never called" apart from "called with undefined". */
let testOverride: MailProvider | undefined | "unset" = "unset";

function __setMailProviderForTests(provider: MailProvider | undefined | "unset"): void {
  if (!env.isTest) throw new Error("__setMailProviderForTests solo puede usarse en NODE_ENV=test");
  testOverride = provider;
}

let client: Resend | undefined;

function resolveMailProvider(): MailProvider | undefined {
  if (env.isTest && testOverride !== "unset") return testOverride;
  if (!env.resendApiKey) return undefined;
  client ??= new Resend(env.resendApiKey);
  return createResendMailProvider(client, env.resendFromEmail);
}

/** Single entry point: absorbs "not configured" (logs, never fakes a send) and never throws. */
async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const provider = resolveMailProvider();
  if (!provider || input.to.length === 0) {
    logger.info(
      { subject: "[redacted]" },
      "Correo no enviado: el correo de avisos no está configurado",
    );
    return { sent: false };
  }
  return provider.send(input);
}

export { resolveMailProvider, sendEmail, __setMailProviderForTests };
export type { MailProvider, SendEmailInput, SendEmailResult };
