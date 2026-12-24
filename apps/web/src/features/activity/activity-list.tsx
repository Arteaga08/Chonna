import type { AuditLogEntry } from "@chonna/shared";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import { ACTION_LABELS, describeMetadata, MODULE_LABELS } from "./labels";

function actorName(entry: AuditLogEntry): string {
  return entry.actor?.name ?? "Sistema";
}

function ActivityList({ entries }: { entries: readonly AuditLogEntry[] }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
        <table className="w-full text-left text-lg">
          <caption className="sr-only">Actividad del panel</caption>
          <thead className="border-b border-line bg-surface-raised text-base text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Fecha
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Quién
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Qué hizo
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Módulo
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((entry) => {
              const detail = describeMetadata(entry.action, entry.metadata);
              return (
                <tr key={entry.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td className="px-4 py-3">{actorName(entry)}</td>
                  <td className="px-4 py-3">
                    {ACTION_LABELS[entry.action]}
                    {detail && <p className="text-base text-ink-muted">{detail}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge>{MODULE_LABELS[entry.module]}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {entries.map((entry) => {
          const detail = describeMetadata(entry.action, entry.metadata);
          return (
            <li key={entry.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xl">{ACTION_LABELS[entry.action]}</p>
                <Badge>{MODULE_LABELS[entry.module]}</Badge>
              </div>
              {detail && <p className="text-base text-ink-muted">{detail}</p>}
              <p className="mt-2 text-base text-ink-muted">
                {actorName(entry)} · {formatDateTime(entry.createdAt)}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export { ActivityList };
