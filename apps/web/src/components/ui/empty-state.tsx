import type { ReactNode } from "react";

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      {icon && <div className="text-ink-muted">{icon}</div>}
      <p className="font-display text-xl text-ink">{title}</p>
      {description && <p className="max-w-md text-lg text-ink-muted">{description}</p>}
      {action}
    </div>
  );
}

export { EmptyState };
