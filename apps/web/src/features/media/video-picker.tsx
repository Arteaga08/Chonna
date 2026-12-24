"use client";

import type { MediaRecord } from "@chonna/shared";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { UploadIcon } from "@/components/ui/icons";
import { useBeforeUnload } from "@/hooks/use-before-unload";
import { uploadVideo } from "./upload-video";
import { readVideoDuration, validateVideoFile } from "./validate-file";

interface VideoPickerProps {
  onUploaded: (record: MediaRecord) => void;
  label?: string;
  disabled?: boolean;
}

/**
 * Picks a video, checks it against the shared limits BEFORE uploading, shows real progress and lets
 * the person cancel. While it uploads, leaving the page asks for confirmation.
 */
function VideoPicker({ onUploaded, label = "Subir video", disabled }: VideoPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<"idle" | "checking" | "uploading">("idle");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string>();

  useBeforeUnload(state === "uploading");
  // Leaving the screen mid-upload cancels it, so no orphaned request keeps running.
  useEffect(() => () => controller.current?.abort(), []);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(undefined);
    setState("checking");
    const problem = validateVideoFile(file, await readVideoDuration(file));
    if (problem) {
      setState("idle");
      setError(problem);
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setPercent(0);
    setState("uploading");
    const result = await uploadVideo(file, { onProgress: setPercent, signal: abort.signal });
    controller.current = null;
    setState("idle");
    if (result.ok) onUploaded(result.record);
    else if (!result.aborted) setError(result.message);
  }

  const busy = state !== "idle";
  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void onFile(event)}
      />
      {state === "uploading" ? (
        <div className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label="Subiendo el video"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-3 w-full overflow-hidden rounded-full bg-surface-raised"
          >
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-200"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p aria-live="polite" className="text-base text-ink-muted">
              Subiendo… {percent} %. No cierres esta pestaña.
            </p>
            <Button variant="danger" size="sm" onClick={() => controller.current?.abort()}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          loading={state === "checking"}
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
          className="self-start"
        >
          {state !== "checking" && <UploadIcon width={16} height={16} />}
          {state === "checking" ? "Revisando el archivo…" : label}
        </Button>
      )}
      <p className="text-base text-ink-muted">MP4, MOV o WEBM de hasta 100 MB y 3 minutos.</p>
      {error && (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export { VideoPicker };
