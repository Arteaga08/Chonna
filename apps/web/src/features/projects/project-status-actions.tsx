"use client";

import { ProjectStatus, type AdminProject } from "@chonna/shared";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { apiRequest, type ApiFailure } from "@/lib/client/api";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import { classifyProjectFailure } from "./project-errors";
import { ProjectStatusBadge } from "./project-status-badge";

interface ProjectStatusActionsProps {
  project: AdminProject;
  /** Unsaved edits: publishing would publish the saved version, not what is on screen. */
  dirty: boolean;
  /** Another call (saving, gallery) is in flight: wait for it so responses cannot overwrite each other. */
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onUpdated: (project: AdminProject) => void;
  /** A 422 on publish: the fields that are missing. */
  onNotPublishable: (fieldErrors: Record<string, string>, message: string) => void;
  /** The view was out of date (409/404): reload the project. */
  onStale: () => void;
  onDeleted: () => void;
}

type Pending = "publish" | "archive" | "delete" | undefined;

function ProjectStatusActions({
  project,
  dirty,
  disabled = false,
  onBusyChange,
  onUpdated,
  onNotPublishable,
  onStale,
  onDeleted,
}: ProjectStatusActionsProps) {
  const toast = useToast();
  const [pending, setPending] = useState<Pending>();
  const [confirm, setConfirm] = useState<"archive" | "delete">();
  const [error, setError] = useState<string>();

  useEffect(() => onBusyChange?.(pending !== undefined), [pending, onBusyChange]);
  const locked = disabled || pending !== undefined;

  const isPublished = project.status === ProjectStatus.PUBLISHED;
  const canDelete = !isPublished;

  function fail(failure: ApiFailure) {
    const result = classifyProjectFailure(failure, "status");
    if (result.kind === "validation") {
      onNotPublishable(result.fieldErrors, result.message);
      setError(undefined);
    } else {
      setError(result.message);
      if (result.kind === "stale" || failure.status === 404) onStale();
    }
  }

  async function run(action: "publish" | "archive") {
    setPending(action);
    setError(undefined);
    const result = await apiRequest<AdminProject>(`/admin/projects/${project.id}/${action}`, {
      method: "POST",
    });
    setPending(undefined);
    setConfirm(undefined);
    if (!result.ok) return fail(result);
    onUpdated(result.data);
    toast({ title: action === "publish" ? "Proyecto publicado" : "Proyecto archivado" });
  }

  async function remove() {
    setPending("delete");
    setError(undefined);
    const result = await apiRequest<null>(`/admin/projects/${project.id}`, { method: "DELETE" });
    setPending(undefined);
    if (!result.ok) {
      setConfirm(undefined);
      return fail(result);
    }
    toast({ title: "Proyecto eliminado" });
    onDeleted();
  }

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <ProjectStatusBadge status={project.status} />
        <p className="mr-auto text-base text-ink-muted">
          {isPublished
            ? "Visible en el sitio."
            : project.status === ProjectStatus.ARCHIVED
              ? "Archivado: no se ve en el sitio."
              : "Borrador: no se ve en el sitio."}
        </p>
        {!isPublished && (
          <Button
            loading={pending === "publish"}
            disabled={dirty || locked}
            onClick={() => void run("publish")}
          >
            {project.status === ProjectStatus.ARCHIVED ? "Publicar de nuevo" : "Publicar"}
          </Button>
        )}
        {project.status !== ProjectStatus.ARCHIVED && (
          <Button variant="secondary" disabled={locked} onClick={() => setConfirm("archive")}>
            Archivar
          </Button>
        )}
        {canDelete && (
          <Button variant="danger" disabled={locked} onClick={() => setConfirm("delete")}>
            Eliminar
          </Button>
        )}
      </div>
      {dirty && !isPublished && (
        <p className="text-base text-ink-muted">Guarda los cambios para poder publicar.</p>
      )}
      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirm === "archive"}
        title={`¿Archivar «${decodeXssEntities(project.title)}»?`}
        description={
          isPublished
            ? "Dejará de verse en el sitio. Podrás publicarlo de nuevo cuando quieras."
            : "Quedará guardado sin verse en el sitio."
        }
        confirmLabel="Archivar"
        tone="primary"
        loading={pending === "archive"}
        onConfirm={() => void run("archive")}
        onCancel={() => setConfirm(undefined)}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title={`¿Eliminar «${decodeXssEntities(project.title)}»?`}
        description="Se borra el proyecto con su portada y su galería. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        loading={pending === "delete"}
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(undefined)}
      />
    </div>
  );
}

export { ProjectStatusActions };
