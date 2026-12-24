import type { AdminLead } from "@chonna/shared";
import Link from "next/link";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import { formatDateTime } from "@/lib/format";
import { LeadStatusBadge } from "./lead-status-badge";

/** Table from md up, cards below it: same data, two layouts. */
function LeadsList({ leads }: { leads: readonly AdminLead[] }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
        <table className="w-full text-left text-lg">
          <caption className="sr-only">Prospectos</caption>
          <thead className="border-b border-line bg-surface-raised text-base text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Recibido
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Prospecto
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Servicio
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Estado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {leads.map((lead) => (
              <tr key={lead.id} className="hover:bg-brand-soft/50">
                <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                  {formatDateTime(lead.createdAt)}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/leads/${lead.id}`}
                    className="font-medium text-brand underline-offset-4 hover:underline"
                  >
                    {decodeXssEntities(lead.name)}
                  </Link>
                  <p className="text-base text-ink-muted">
                    {lead.company ? `${decodeXssEntities(lead.company)} · ` : ""}
                    {lead.email}
                  </p>
                </td>
                <td className="px-4 py-3">
                  {lead.service?.name ?? <span className="text-ink-muted">Sin servicio</span>}
                </td>
                <td className="px-4 py-3">
                  <LeadStatusBadge status={lead.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {leads.map((lead) => (
          <li key={lead.id}>
            <Link
              href={`/admin/leads/${lead.id}`}
              className="block rounded-2xl border border-line bg-surface p-4 active:bg-brand-soft/50"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xl font-medium text-brand">{decodeXssEntities(lead.name)}</p>
                <LeadStatusBadge status={lead.status} />
              </div>
              <p className="mt-0.5 text-base text-ink-muted">
                {lead.company ? `${decodeXssEntities(lead.company)} · ` : ""}
                {lead.email}
              </p>
              <p className="mt-2 text-base">{lead.service?.name ?? "Sin servicio"}</p>
              <p className="text-base text-ink-muted">{formatDateTime(lead.createdAt)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export { LeadsList };
