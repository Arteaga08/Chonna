"use client";

import type { AdminService } from "@chonna/shared";
import { ImageFolder } from "@chonna/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { serviceCoverAlt } from "@/lib/media-alt";
import { Button } from "@/components/ui/button";
import { TextArea, TextInput } from "@/components/ui/field";
import { Toggle } from "@/components/ui/toggle";
import { useToast } from "@/components/ui/toast";
import { ImageField } from "@/features/media/image-field";
import { UNCHANGED, type ImageChange } from "@/features/media/image-change";
import { apiRequest } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";
import { buildServicePayload } from "./service-payload";

/** Creates (no `service`) or edits (with `service`). The slug is derived by the API and never edited. */
function ServiceForm({ service }: { service?: AdminService }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(service?.name ?? "");
  const [tagline, setTagline] = useState(service?.tagline ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [isActive, setIsActive] = useState(service?.isActive ?? true);
  const [cover, setCover] = useState<ImageChange>(UNCHANGED);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(undefined);
    setFieldErrors({});
    const payload = buildServicePayload({ name, tagline, description, isActive }, cover);
    const result = service
      ? await apiRequest<AdminService>(`/admin/services/${service.id}`, {
          method: "PATCH",
          json: payload,
        })
      : await apiRequest<AdminService>("/admin/services", { method: "POST", json: payload });
    setSaving(false);
    if (!result.ok) {
      const failure = toFormErrors(result);
      setFieldErrors(failure.fieldErrors);
      setFormError(failure.formError);
      toast({ variant: "error", title: "No se guardó el servicio" });
      return;
    }
    toast({ title: service ? "Servicio actualizado" : "Servicio creado" });
    if (service) {
      setCover(UNCHANGED);
      router.refresh();
    } else {
      router.push("/admin/services");
      router.refresh();
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex max-w-3xl flex-col gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <TextInput
        label="Nombre"
        name="name"
        placeholder="Campañas UGC"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fieldErrors.name}
        maxLength={80}
        required
      />
      <TextInput
        label="Frase corta"
        name="tagline"
        placeholder="Contenido real de gente real"
        helper="Aparece debajo del nombre en el sitio."
        value={tagline}
        onChange={(e) => setTagline(e.target.value)}
        error={fieldErrors.tagline}
        maxLength={160}
      />
      <TextArea
        label="Descripción"
        name="description"
        placeholder="Creamos videos y fotos con creadores que hablan como tus clientes…"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        error={fieldErrors.description}
        maxLength={2000}
      />
      <ImageField
        label="Imagen de portada"
        folder={ImageFolder.SERVICES}
        existing={service?.coverImage ?? null}
        change={cover}
        onChange={setCover}
        hint="Horizontal, de preferencia 1600 × 1000 px. JPG, PNG o WEBP de hasta 10 MB."
        error={fieldErrors.coverImage}
        altError={fieldErrors["coverImage.alt"]}
        altFallbackLabel="el nombre del servicio"
        altFallback={serviceCoverAlt(null, name)}
      />
      <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-raised p-4">
        <div>
          <p className="text-lg font-medium">Visible en el sitio</p>
          <p className="text-base text-ink-muted">
            Si lo apagas, el servicio se oculta pero no se borra.
          </p>
        </div>
        <Toggle label="Visible en el sitio" checked={isActive} onChange={setIsActive} />
      </div>
      {formError && (
        <p role="alert" className="text-base text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Link
          href="/admin/services"
          className="inline-flex h-11 items-center rounded-lg bg-danger px-4 text-lg font-medium text-white hover:brightness-90"
        >
          Cancelar
        </Link>
        <Button type="submit" loading={saving}>
          {service ? "Guardar cambios" : "Crear servicio"}
        </Button>
      </div>
    </form>
  );
}

export { ServiceForm };
