"use client";

import type { AdminProject } from "@chonna/shared";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { apiRequest } from "@/lib/client/api";
import { GalleryManager } from "./gallery-manager";
import { classifyProjectFailure } from "./project-errors";
import { ProjectEditor, type ServiceOption } from "./project-editor";
import type { ProjectPayload } from "./project-payload";
import { ProjectStatusActions } from "./project-status-actions";

interface Feedback {
  fieldErrors: Record<string, string>;
  formError: string | undefined;
  conflict: boolean;
}

const NO_FEEDBACK: Feedback = { fieldErrors: {}, formError: undefined, conflict: false };

/**
 * The edit screen of one project. It keeps the project as the API last returned it (every call
 * answers with the whole project), so a gallery change or a publish never remounts the form and
 * never wipes what is being typed. Only «Ver la versión actual» replaces the form on purpose.
 */
function ProjectWorkspace({
  initialProject,
  services,
}: {
  initialProject: AdminProject;
  services: readonly ServiceOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [project, setProject] = useState(initialProject);
  const [epoch, setEpoch] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(NO_FEEDBACK);

  const [statusBusy, setStatusBusy] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);

  /**
   * Fetches the server version. `replaceForm` remounts the editor (only «Ver la versión actual»);
   * the automatic refreshes after a stale status/gallery call keep what is being typed.
   */
  const loadLatest = useCallback(
    async (replaceForm: boolean) => {
      const result = await apiRequest<AdminProject>(`/admin/projects/${initialProject.id}`);
      if (!result.ok) {
        if (result.status === 404) {
          toast({ variant: "error", title: "Este proyecto ya no existe" });
          router.push("/admin/projects");
          return;
        }
        setFeedback({
          ...NO_FEEDBACK,
          formError: "No pudimos cargar la versión actual, intenta de nuevo",
        });
        return;
      }
      setProject(result.data);
      if (replaceForm) setFeedback(NO_FEEDBACK);
      if (replaceForm) setEpoch((current) => current + 1);
    },
    [initialProject.id, router, toast],
  );

  async function save(payload: ProjectPayload): Promise<AdminProject | undefined> {
    setSaving(true);
    setFeedback(NO_FEEDBACK);
    const result = await apiRequest<AdminProject>(`/admin/projects/${project.id}`, {
      method: "PATCH",
      json: payload,
    });
    setSaving(false);
    if (!result.ok) {
      const failure = classifyProjectFailure(result, "save");
      setFeedback({
        fieldErrors: failure.fieldErrors,
        formError: failure.message,
        conflict: failure.kind === "conflict",
      });
      toast({ variant: "error", title: "No se guardó el proyecto" });
      return undefined;
    }
    setProject(result.data);
    toast({ title: "Cambios guardados" });
    router.refresh();
    return result.data;
  }

  return (
    <>
      <ProjectStatusActions
        project={project}
        dirty={dirty}
        disabled={saving || galleryBusy}
        onBusyChange={setStatusBusy}
        onUpdated={(next) => {
          setProject(next);
          setFeedback(NO_FEEDBACK);
          router.refresh();
        }}
        onNotPublishable={(fieldErrors, message) =>
          setFeedback({ fieldErrors, formError: message, conflict: false })
        }
        onStale={() => void loadLatest(false)}
        onDeleted={() => {
          router.push("/admin/projects");
          router.refresh();
        }}
      />
      <ProjectEditor
        key={epoch}
        project={project}
        services={services}
        fieldErrors={feedback.fieldErrors}
        formError={feedback.formError}
        conflict={feedback.conflict}
        saving={saving}
        blocked={statusBusy || galleryBusy}
        onSubmit={save}
        onDirtyChange={setDirty}
        onReloadLatest={() => void loadLatest(true)}
      />
      <GalleryManager
        projectId={project.id}
        items={project.gallery}
        disabled={saving || statusBusy}
        onBusyChange={setGalleryBusy}
        onProject={setProject}
        onStale={() => void loadLatest(false)}
      />
    </>
  );
}

export { ProjectWorkspace };
