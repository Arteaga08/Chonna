"use client";

import type { ImageFolder, MediaAsset } from "@chonna/shared";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { ImageIcon, UploadIcon } from "@/components/ui/icons";
import { toFormErrors } from "@/lib/client/form-errors";
import { decodeXssEntities } from "@/lib/decode-xss-entities";
import { VideoPicker } from "./video-picker";
import { cn } from "@/lib/cn";
import type { ImageChange } from "./image-change";
import { deleteMediaQuietly, uploadImage } from "./upload-image";
import { validateImageFile } from "./validate-file";

interface ImageFieldProps {
  label: string;
  folder: ImageFolder;
  /** The image already saved on the server, if any. It carries no mediaId, so it can only be kept, replaced or removed. */
  existing: MediaAsset | null;
  change: ImageChange;
  onChange: (change: ImageChange) => void;
  hint?: string;
  /** Field errors from the API, e.g. `cover` and `cover.alt`. */
  error?: string | undefined;
  altError?: string | undefined;
  disabled?: boolean;
  /** Covers may be a video too; logos and service covers are images only. */
  allowVideo?: boolean;
  /** What an empty alt falls back to, as said to the person: «el título», «el nombre del cliente»… */
  altFallbackLabel: string;
  /** The derived alt itself, used for the preview of a saved image with no text. */
  altFallback: string;
}

function ImageField({
  label,
  folder,
  existing,
  change,
  onChange,
  hint,
  error,
  altError,
  disabled,
  allowVideo = false,
  altFallbackLabel,
  altFallback,
}: ImageFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string>();

  const previewUrl =
    change.kind === "new"
      ? change.previewUrl
      : change.kind === "unchanged"
        ? (existing?.url ?? null)
        : null;
  const previewIsVideo =
    change.kind === "new"
      ? change.resourceType === "video"
      : change.kind === "unchanged" && existing?.resourceType === "video";
  const newIsVideo = change.kind === "new" && change.resourceType === "video";
  const shownError = localError ?? error;
  const hasImage = previewUrl !== null;

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLocalError(undefined);
    const problem = validateImageFile(file);
    if (problem) {
      setLocalError(problem);
      return;
    }
    setUploading(true);
    const result = await uploadImage(file, folder);
    setUploading(false);
    if (!result.ok) {
      setLocalError(toFormErrors(result).formError);
      return;
    }
    // A previous unsaved upload is replaced: drop it so it does not linger in the registry.
    if (change.kind === "new") void deleteMediaQuietly(change.mediaId);
    onChange({
      kind: "new",
      mediaId: result.data.id,
      alt: change.kind === "new" ? change.alt : "",
      previewUrl: result.data.url,
      resourceType: "image",
    });
  }

  function onVideoUploaded(record: { id: string; url: string }) {
    if (change.kind === "new") void deleteMediaQuietly(change.mediaId);
    setLocalError(undefined);
    onChange({
      kind: "new",
      mediaId: record.id,
      alt: change.kind === "new" ? change.alt : "",
      previewUrl: record.url,
      resourceType: "video",
    });
  }

  function discardNew() {
    if (change.kind === "new") void deleteMediaQuietly(change.mediaId);
    setLocalError(undefined);
    onChange({ kind: "unchanged" });
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="mb-1 text-lg font-medium">{label}</legend>
      <div className="flex flex-col gap-4 sm:flex-row">
        <div
          className={cn(
            "grid aspect-[16/10] w-full max-w-xs shrink-0 place-items-center overflow-hidden rounded-xl border bg-surface-raised",
            shownError ? "border-danger" : "border-line-strong",
          )}
        >
          {previewUrl && previewIsVideo ? (
            <video
              src={previewUrl}
              controls
              muted
              preload="metadata"
              aria-label={`${label}: vista previa del video`}
              className="size-full object-cover"
            />
          ) : previewUrl ? (
            // Cloudinary already serves an optimised file; a plain img keeps the preview exact.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={
                change.kind === "new"
                  ? change.alt || altFallback
                  : decodeXssEntities(existing?.alt) || altFallback
              }
              className="size-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 text-ink-muted">
              <ImageIcon width={28} height={28} />
              <span className="text-base">
                {change.kind === "removed" ? "Se quitará al guardar" : "Sin imagen"}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-3">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => void onFile(event)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {!uploading && <UploadIcon width={16} height={16} />}
              {uploading ? "Subiendo…" : hasImage ? "Reemplazar imagen" : "Subir imagen"}
            </Button>
            {change.kind === "new" && (
              <Button variant="danger" size="sm" onClick={discardNew}>
                {newIsVideo ? "Descartar video nuevo" : "Descartar imagen nueva"}
              </Button>
            )}
            {change.kind === "unchanged" && existing && (
              <Button variant="danger" size="sm" onClick={() => onChange({ kind: "removed" })}>
                Quitar imagen
              </Button>
            )}
            {change.kind === "removed" && (
              <Button variant="secondary" size="sm" onClick={() => onChange({ kind: "unchanged" })}>
                Deshacer
              </Button>
            )}
          </div>
          <p className="text-base text-ink-muted">{hint ?? "JPG, PNG o WEBP de hasta 10 MB."}</p>
          {allowVideo && (
            <VideoPicker
              label={previewIsVideo ? "Reemplazar por otro video" : "Usar un video"}
              onUploaded={onVideoUploaded}
              disabled={disabled}
            />
          )}
          {shownError && (
            <p role="alert" className="text-base text-danger">
              {shownError}
            </p>
          )}
          {change.kind === "new" && (
            <TextInput
              label={
                newIsVideo ? "Descripción del video (opcional)" : "Texto alternativo (opcional)"
              }
              placeholder={
                newIsVideo
                  ? "Recorrido por el restaurante"
                  : "Fachada de la taquería con el letrero encendido"
              }
              helper={
                newIsVideo
                  ? "Ayuda a quien no puede verlo."
                  : `Describe la imagen para quien no puede verla. Si lo dejas vacío usaremos ${altFallbackLabel}.`
              }
              value={change.alt}
              onChange={(event) => onChange({ ...change, alt: event.target.value })}
              error={altError}
              maxLength={200}
            />
          )}
          {change.kind === "unchanged" && existing && (
            <p className="text-base text-ink-muted">
              Texto alternativo actual:{" "}
              <span className="text-ink">
                {decodeXssEntities(existing.alt) || `ninguno (usamos ${altFallbackLabel})`}
              </span>
              . Para cambiarlo, reemplaza el archivo.
            </p>
          )}
        </div>
      </div>
    </fieldset>
  );
}

export { ImageField };
