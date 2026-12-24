"use client";

import type { AdminProject } from "@chonna/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { apiRequest } from "@/lib/client/api";
import { classifyProjectFailure } from "./project-errors";
import { ProjectEditor, type ServiceOption } from "./project-editor";
import type { ProjectPayload } from "./project-payload";

/** New project: it is created as a draft, then the person lands on its edit screen (where the gallery lives). */
function ProjectCreate({ services }: { services: readonly ServiceOption[] }) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [created, setCreated] = useState(false);
  const [, setDirty] = useState(false);

  async function create(payload: ProjectPayload): Promise<AdminProject | undefined> {
    setSaving(true);
    setFormError(undefined);
    setFieldErrors({});
    const result = await apiRequest<AdminProject>("/admin/projects", {
      method: "POST",
      json: payload,
    });
    if (!result.ok) {
      setSaving(false);
      const failure = classifyProjectFailure(result, "save");
      setFieldErrors(failure.fieldErrors);
      setFormError(failure.message);
      toast({ variant: "error", title: "No se creó el proyecto" });
      return undefined;
    }
    toast({ title: "Proyecto creado como borrador" });
    try {
      router.push(`/admin/projects/${result.data.id}`);
      router.refresh();
    } catch {
      // The project exists: the button must not wait forever, nor invite a second «Crear» (a duplicate).
      setSaving(false);
      setCreated(true);
      setFormError(
        "El proyecto se creó como borrador, pero no pudimos abrirlo. Búscalo en la lista de proyectos.",
      );
    }
    return undefined;
  }

  return (
    <ProjectEditor
      services={services}
      fieldErrors={fieldErrors}
      formError={formError}
      conflict={false}
      saving={saving}
      blocked={created}
      onSubmit={create}
      onDirtyChange={setDirty}
      onReloadLatest={() => undefined}
    />
  );
}

export { ProjectCreate };
