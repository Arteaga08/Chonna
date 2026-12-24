"use client";

import { ImageFolder } from "@chonna/shared";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { ImageIcon, LinkIcon, UploadIcon } from "@/components/ui/icons";
import { deleteMediaQuietly, uploadImage } from "@/features/media/upload-image";
import { validateImageFile } from "@/features/media/validate-file";
import { VideoPicker } from "@/features/media/video-picker";
import { toFormErrors } from "@/lib/client/form-errors";
import { validateGalleryDraft, type GalleryDraft } from "./gallery-payload";

interface GalleryAdderProps {
  disabled: boolean;
  /** Sends the draft to the API; resolves with an error message, or nothing when it was added. */
  onAdd: (draft: GalleryDraft) => Promise<string | undefined>;
}

type Mode = "image" | "video" | "link";

/**
 * Three ways to add to the gallery. Images and videos are uploaded first, then described (alt) and
 * added; a file that is discarded before adding is removed from the registry again.
 */
function GalleryAdder({ disabled, onAdd }: GalleryAdderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>();
  const [draft, setDraft] = useState<GalleryDraft>();
  const [uploading, setUploading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Leaving the screen with an uploaded draft that was never added would leave it orphaned in the registry.
  const draftRef = useRef<GalleryDraft | undefined>(undefined);
  const addingRef = useRef(false);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true; // StrictMode runs the cleanup once on purpose in development
    return () => {
      mountedRef.current = false;
      const pending = draftRef.current;
      if (pending && pending.kind !== "link" && !addingRef.current)
        void deleteMediaQuietly(pending.mediaId);
    };
  }, []);

  function reset() {
    setMode(undefined);
    setDraft(undefined);
    setError(undefined);
    setFieldErrors({});
  }

  function discard() {
    if (draft && draft.kind !== "link") void deleteMediaQuietly(draft.mediaId);
    reset();
  }

  function choose(next: Mode) {
    if (draft && draft.kind !== "link") void deleteMediaQuietly(draft.mediaId);
    setMode(next);
    setError(undefined);
    setFieldErrors({});
    setDraft(next === "link" ? { kind: "link", url: "", label: "" } : undefined);
    if (next === "image") inputRef.current?.click();
  }

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) return setError(problem);
    setError(undefined);
    setUploading(true);
    const result = await uploadImage(file, ImageFolder.PROJECTS);
    if (!mountedRef.current) {
      // The screen went away mid-upload: nobody will add this file, so do not leave it in the registry.
      if (result.ok) void deleteMediaQuietly(result.data.id);
      return;
    }
    setUploading(false);
    if (!result.ok) return setError(toFormErrors(result).formError);
    setDraft({ kind: "image", mediaId: result.data.id, previewUrl: result.data.url, alt: "" });
  }

  async function submit() {
    if (!draft) return;
    const problems = validateGalleryDraft(draft);
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return;
    setAdding(true);
    addingRef.current = true;
    const failure = await onAdd(draft);
    addingRef.current = false;
    setAdding(false);
    if (failure) return setError(failure);
    reset();
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-surface-raised p-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void onFile(event)}
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Agregar a la galería">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || uploading || adding}
          data-add-gallery=""
          onClick={() => choose("image")}
        >
          <ImageIcon width={16} height={16} />
          Agregar imagen
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || uploading || adding}
          onClick={() => choose("video")}
        >
          <UploadIcon width={16} height={16} />
          Agregar video
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || uploading || adding}
          onClick={() => choose("link")}
        >
          <LinkIcon width={16} height={16} />
          Agregar enlace
        </Button>
      </div>

      {mode === "image" && !draft && (
        <p className="text-base text-ink-muted" aria-live="polite">
          {uploading ? "Subiendo la imagen…" : "Elige una imagen JPG, PNG o WEBP de hasta 10 MB."}
        </p>
      )}
      {mode === "video" && !draft && (
        <VideoPicker
          label="Elegir video"
          disabled={disabled}
          onUploaded={(record) =>
            setDraft({ kind: "video", mediaId: record.id, previewUrl: record.url, alt: "" })
          }
        />
      )}

      {draft && draft.kind !== "link" && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="aspect-[16/10] w-full max-w-56 shrink-0 overflow-hidden rounded-lg border border-line-strong bg-surface">
            {draft.kind === "video" ? (
              <video
                src={draft.previewUrl}
                controls
                muted
                preload="metadata"
                aria-label="Vista previa del video"
                className="size-full object-cover"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={draft.previewUrl}
                alt={draft.alt || "Vista previa de la imagen nueva"}
                className="size-full object-cover"
              />
            )}
          </div>
          <TextInput
            fieldClassName="flex-1"
            label={
              draft.kind === "video"
                ? "Descripción del video (opcional)"
                : "Texto alternativo (opcional)"
            }
            placeholder={
              draft.kind === "video"
                ? "Recorrido por la cocina"
                : "Cliente sonriendo con un plato de tacos"
            }
            helper={
              draft.kind === "video"
                ? "Ayuda a quien no puede verlo."
                : "Describe la imagen para quien no puede verla. Si lo dejas vacío usaremos el título del proyecto."
            }
            value={draft.alt}
            onChange={(event) => setDraft({ ...draft, alt: event.target.value })}
            error={fieldErrors.alt}
            maxLength={200}
          />
        </div>
      )}
      {draft?.kind === "link" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Dirección"
            type="url"
            placeholder="https://www.youtube.com/watch?v=abc123"
            value={draft.url}
            onChange={(event) => setDraft({ ...draft, url: event.target.value })}
            error={fieldErrors.url}
          />
          <TextInput
            label="Texto del enlace (opcional)"
            placeholder="Ver el video completo"
            value={draft.label}
            onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            maxLength={120}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}
      {draft && (
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="danger" size="sm" disabled={adding} onClick={discard}>
            Descartar
          </Button>
          <Button size="sm" loading={adding} onClick={() => void submit()}>
            Agregar a la galería
          </Button>
        </div>
      )}
      {mode && !draft && !uploading && (
        <Button variant="ghost" size="sm" className="self-start" onClick={reset}>
          Cancelar
        </Button>
      )}
    </div>
  );
}

export { GalleryAdder };
