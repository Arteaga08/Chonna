"use client";

import type { AdminSettings, ContactSettings } from "@chonna/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiRequest } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";
import {
  buildContactPatch,
  toFormValues,
  type ContactFormValues,
  type ContactKey,
} from "./contact-diff";

interface FieldCopy {
  key: ContactKey;
  label: string;
  description: string;
  placeholder: string;
  type?: "email" | "url" | "tel";
}

const FIELDS: readonly FieldCopy[] = [
  {
    key: "whatsapp",
    label: "WhatsApp",
    description:
      "Número al que llegan los mensajes del botón de WhatsApp. Con lada de país y solo números.",
    placeholder: "526181234567",
    type: "tel",
  },
  {
    key: "email",
    label: "Correo de contacto",
    description: "Correo que se muestra en el sitio para escribirles.",
    placeholder: "hola@chonna.mx",
    type: "email",
  },
  {
    key: "instagram",
    label: "Instagram",
    description: "Enlace completo al perfil.",
    placeholder: "https://instagram.com/chonna.ec",
    type: "url",
  },
  {
    key: "tiktok",
    label: "TikTok",
    description: "Enlace completo al perfil.",
    placeholder: "https://tiktok.com/@chonna.ec",
    type: "url",
  },
  {
    key: "facebook",
    label: "Facebook",
    description: "Enlace completo a la página.",
    placeholder: "https://facebook.com/chonna.ec",
    type: "url",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    description: "Enlace completo a la página de la empresa.",
    placeholder: "https://linkedin.com/company/chonna",
    type: "url",
  },
];

/** Full-width settings layout: what the field is on the left, the field on the right. */
function ContactForm({ initial }: { initial: ContactSettings }) {
  const router = useRouter();
  const toast = useToast();
  const [stored, setStored] = useState(initial);
  const [values, setValues] = useState<ContactFormValues>(() => toFormValues(initial));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const patch = buildContactPatch(stored, values);
  const hasChanges = Object.keys(patch).length > 0;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!hasChanges) return;
    setSaving(true);
    setFormError(undefined);
    setFieldErrors({});
    const result = await apiRequest<AdminSettings>("/admin/settings/contact", {
      method: "PATCH",
      json: patch,
    });
    setSaving(false);
    if (!result.ok) {
      const failure = toFormErrors(result);
      setFieldErrors(failure.fieldErrors);
      setFormError(failure.formError);
      toast({ variant: "error", title: "No se guardaron los cambios" });
      return;
    }
    setStored(result.data.contact);
    setValues(toFormValues(result.data.contact));
    toast({ title: "Datos de contacto guardados" });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-2xl border border-line bg-surface">
      <ul className="divide-y divide-line">
        {FIELDS.map((field) => (
          <li
            key={field.key}
            className="grid gap-3 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8"
          >
            <div>
              <p className="text-xl font-medium">{field.label}</p>
              <p className="max-w-prose text-base text-ink-muted">{field.description}</p>
            </div>
            <TextInput
              label={field.label}
              name={field.key}
              type={field.type}
              placeholder={field.placeholder}
              value={values[field.key]}
              onChange={(event) =>
                setValues((current) => ({ ...current, [field.key]: event.target.value }))
              }
              error={fieldErrors[field.key]}
              className="[&]:text-xl"
              fieldClassName="[&>label]:sr-only"
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line p-4">
        {formError && (
          <p role="alert" className="mr-auto text-base text-danger">
            {formError}
          </p>
        )}
        <Button type="submit" loading={saving} disabled={!hasChanges}>
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}

export { ContactForm };
