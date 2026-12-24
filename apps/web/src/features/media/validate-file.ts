import { MEDIA_LIMITS } from "@chonna/shared";
import { formatDuration } from "@/lib/format";

/**
 * Pre-flight checks with the shared limits, so a wrong file fails right here with a plain message
 * instead of after a long upload. The API re-validates everything: this is only the early warning.
 */

const MB = 1024 * 1024;

function megabytes(bytes: number): string {
  const value = bytes / MB;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function validateImageFile(file: File): string | null {
  if (!(MEDIA_LIMITS.imageAllowedMimes as readonly string[]).includes(file.type))
    return "Usa una imagen JPG, PNG o WEBP.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MEDIA_LIMITS.imageMaxBytes) {
    return `La imagen pesa ${megabytes(file.size)} MB; el máximo es ${MEDIA_LIMITS.imageMaxBytes / MB} MB.`;
  }
  return null;
}

function videoExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** `durationSeconds` is null when the browser could not read it (e.g. a .mov it cannot decode). */
function validateVideoFile(file: File, durationSeconds: number | null): string | null {
  if (!(MEDIA_LIMITS.videoAllowedFormats as readonly string[]).includes(videoExtension(file.name)))
    return "El video debe ser MP4, MOV o WEBM.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MEDIA_LIMITS.videoMaxBytes) {
    return `El video pesa ${megabytes(file.size)} MB; el máximo es ${MEDIA_LIMITS.videoMaxBytes / MB} MB.`;
  }
  if (durationSeconds !== null && durationSeconds > MEDIA_LIMITS.videoMaxDurationSeconds) {
    return `El video dura ${formatDuration(durationSeconds)}; el máximo es ${formatDuration(MEDIA_LIMITS.videoMaxDurationSeconds)}.`;
  }
  return null;
}

const READ_TIMEOUT_MS = 5000;

/** Reads the length from the file's metadata only (nothing is uploaded). Null when unreadable. */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (value: number | null) => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), READ_TIMEOUT_MS);
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export { validateImageFile, validateVideoFile, readVideoDuration };
