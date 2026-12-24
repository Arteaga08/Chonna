import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { escapeHtml } from "../utils/escape-html.js";
import { sendEmail } from "./mail-provider.js";
import { createNotifier } from "./notifier.js";

/**
 * New-lead alert on both channels, with the full lead (agreed for M3): Telegram for reading it on
 * the phone in seconds, email to ADMIN_ALERT_EMAIL as the backup. Each channel runs with its own
 * `.catch()`: one failing or hanging never cancels the other, and neither can affect the response.
 */

interface LeadNotificationData {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  serviceName: string | null;
  message: string;
  createdAt: Date;
}

function panelUrl(leadId: string): string {
  return `${env.clientUrl.replace(/\/+$/, "")}/admin/leads/${leadId}`;
}

function leadLines(lead: LeadNotificationData): [string, string][] {
  return [
    ["Nombre", lead.name],
    ["Correo", lead.email],
    ["Teléfono", lead.phone ?? "—"],
    ["Empresa", lead.company ?? "—"],
    ["Servicio", lead.serviceName ?? "Sin especificar"],
  ];
}

function buildTelegramAlert(lead: LeadNotificationData) {
  const lines = leadLines(lead).map(([label, value]) => `${label}: ${value}`);
  return {
    kind: "lead.created",
    title: `Nuevo prospecto: ${lead.name}`,
    body: `${lines.join("\n")}\n\nMensaje:\n${lead.message}\n\nVer en el panel: ${panelUrl(lead.id)}`,
  };
}

function buildEmail(lead: LeadNotificationData) {
  const rows = leadLines(lead)
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#555"><strong>${label}</strong></td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const message = escapeHtml(lead.message).replace(/\n/g, "<br>");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#010000">
<h2 style="color:#0B369A">Nuevo prospecto desde el sitio</h2>
<table>${rows}</table>
<h3 style="color:#0B369A">Mensaje</h3>
<p>${message}</p>
<p><a href="${escapeHtml(panelUrl(lead.id))}">Ver el prospecto en el panel</a></p>
</div>`;
  return { subject: `Nuevo prospecto: ${lead.name}`, html };
}

/** Fire-and-forget: returns immediately; failures only reach the log (without personal data). */
function notifyNewLead(lead: LeadNotificationData): void {
  void createNotifier()
    .notifyAdmin(buildTelegramAlert(lead))
    .catch((error: unknown) => {
      logger.warn({ err: error, leadId: lead.id }, "Falló el aviso de lead por Telegram");
    });

  const email = buildEmail(lead);
  void sendEmail({
    to: [...env.adminAlertEmails],
    ...email,
    idempotencyKey: `lead-${lead.id}`,
  }).catch((error: unknown) => {
    logger.warn({ err: error, leadId: lead.id }, "Falló el aviso de lead por correo");
  });
}

export { notifyNewLead, buildTelegramAlert, buildEmail };
export type { LeadNotificationData };
