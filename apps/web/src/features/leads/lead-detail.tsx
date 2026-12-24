"use client";

import { LEAD_STATUS_LABELS, type AdminLead } from "@chonna/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiRequest } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import { formatDateTime } from "@/lib/format";
import { LeadStatusBadge } from "./lead-status-badge";
import { nextLeadTransition } from "./transitions";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-base text-ink-muted">{label}</dt>
      <dd className="text-xl">{children}</dd>
    </div>
  );
}

/** Remounted by the page (`key`) after each refresh, so it always starts from the server's lead. */
function LeadDetail({ lead: initial }: { lead: AdminLead }) {
  const router = useRouter();
  const toast = useToast();
  const [lead, setLead] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const transition = nextLeadTransition(lead.status);

  async function changeStatus() {
    setBusy(true);
    setError(undefined);
    const result = await apiRequest<AdminLead>(`/admin/leads/${lead.id}/status`, {
      method: "PATCH",
      json: { status: transition.to },
    });
    setBusy(false);
    if (result.ok) {
      setLead(result.data);
      toast({ title: `Prospecto: ${LEAD_STATUS_LABELS[result.data.status].toLowerCase()}` });
      router.refresh();
      return;
    }
    setError(toFormErrors(result).formError);
    // Someone else moved it first (409) or it vanished: show what is true now.
    if (result.status === 409 || result.status === 404) router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="lead-title"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="lead-title" className="font-display text-3xl">
              {decodeXssEntities(lead.name)}
            </h1>
            {lead.company && (
              <p className="text-xl text-ink-muted">{decodeXssEntities(lead.company)}</p>
            )}
          </div>
          <LeadStatusBadge status={lead.status} />
        </div>

        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <Detail label="Correo">
            <a
              href={`mailto:${lead.email}`}
              className="break-all text-brand underline underline-offset-4"
            >
              {lead.email}
            </a>
          </Detail>
          <Detail label="Teléfono">
            {lead.phone ? (
              <a
                href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}
                className="text-brand underline underline-offset-4"
              >
                {lead.phone}
              </a>
            ) : (
              <span className="text-ink-muted">No lo dejó</span>
            )}
          </Detail>
          <Detail label="Servicio de interés">
            {lead.service?.name ?? <span className="text-ink-muted">Sin servicio</span>}
          </Detail>
          <Detail label="Recibido">{formatDateTime(lead.createdAt)}</Detail>
        </dl>

        <h2 className="mt-8 text-lg font-medium text-ink-muted">Mensaje</h2>
        {/* Rendered as text: React escapes it again, so decoding the API's entities is safe. */}
        <p className="mt-1 max-w-prose whitespace-pre-wrap text-xl leading-relaxed">
          {decodeXssEntities(lead.message)}
        </p>

        <div className="mt-8 border-t border-line pt-5">
          <Button onClick={() => void changeStatus()} loading={busy}>
            {transition.label}
          </Button>
          {error && (
            <p role="alert" className="mt-3 text-base text-danger">
              {error}
            </p>
          )}
        </div>
      </section>

      <section
        aria-labelledby="history-title"
        className="h-fit rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="history-title" className="font-display text-2xl">
          Historial
        </h2>
        {lead.statusHistory.length === 0 ? (
          <p className="mt-3 text-lg text-ink-muted">Todavía no hay cambios de estado.</p>
        ) : (
          <ol className="mt-4 flex flex-col gap-4 border-l-2 border-line pl-4">
            {[...lead.statusHistory].reverse().map((change) => (
              <li key={`${change.changedAt}-${change.to}`}>
                <p className="text-lg">
                  {LEAD_STATUS_LABELS[change.from]} →{" "}
                  <strong>{LEAD_STATUS_LABELS[change.to]}</strong>
                </p>
                <p className="text-base text-ink-muted">
                  {change.actor ? change.actor.name : "Sistema"} ·{" "}
                  {formatDateTime(change.changedAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-6 text-base text-ink-muted">
          Aviso de privacidad aceptado el {formatDateTime(lead.privacyAcceptedAt)}
        </p>
      </section>
    </div>
  );
}

export { LeadDetail };
