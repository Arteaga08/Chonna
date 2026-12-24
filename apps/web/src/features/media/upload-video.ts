import type { MediaRecord, VideoUploadSignature } from "@chonna/shared";
import { apiRequest } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";

/**
 * Videos skip our server: sign -> upload straight to Cloudinary (XHR, for progress and cancel) ->
 * register. The registration is what makes the file usable: the API verifies the real resource
 * before accepting it, so a tab closed halfway only leaves an unregistered file at the provider.
 */

interface XhrLike {
  upload: {
    onprogress:
      ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null;
  };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  onabort: (() => void) | null;
  ontimeout: (() => void) | null;
  status: number;
  responseText: string;
  timeout: number;
  open(method: string, url: string): void;
  send(body: FormData): void;
  abort(): void;
}

interface UploadVideoOptions {
  onProgress: (percent: number) => void;
  signal?: AbortSignal;
  createXhr?: () => XhrLike;
}

type UploadVideoResult =
  { ok: true; record: MediaRecord } | { ok: false; aborted: boolean; message: string };

const CLOUDINARY_HOST = "api.cloudinary.com";
const UPLOAD_TIMEOUT_MS = 15 * 60 * 1000;
const GENERIC_FAILURE = "No pudimos subir el video. Intenta de nuevo.";
const CONNECTION_FAILURE =
  "Se cortó la conexión mientras subía el video. Revisa tu internet e intenta de nuevo.";

const fail = (message: string): UploadVideoResult => ({ ok: false, aborted: false, message });
const aborted = (): UploadVideoResult => ({
  ok: false,
  aborted: true,
  message: "Subida cancelada.",
});

function isCloudinaryUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === CLOUDINARY_HOST;
  } catch {
    return false;
  }
}

/** Exactly the signed fields: any extra or missing one makes Cloudinary reject the signature. */
function buildUploadForm(file: File, signature: VideoUploadSignature): FormData {
  const form = new FormData();
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("public_id", signature.publicId);
  form.append("allowed_formats", signature.allowedFormats);
  form.append("overwrite", String(signature.overwrite));
  form.append("file", file);
  return form;
}

function sendToCloudinary(
  file: File,
  signature: VideoUploadSignature,
  options: UploadVideoOptions,
): Promise<UploadVideoResult | "uploaded"> {
  return new Promise((resolve) => {
    const xhr = (options.createXhr ?? (() => new XMLHttpRequest() as unknown as XhrLike))();
    const onAbort = () => xhr.abort();
    const cleanup = () => options.signal?.removeEventListener("abort", onAbort);

    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        options.onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      cleanup();
      // The provider's own message is technical ("Invalid Signature…"): it is never shown.
      resolve(xhr.status >= 200 && xhr.status < 300 ? "uploaded" : fail(GENERIC_FAILURE));
    };
    xhr.onerror = () => {
      cleanup();
      resolve(fail(CONNECTION_FAILURE));
    };
    xhr.ontimeout = () => {
      cleanup();
      resolve(fail(CONNECTION_FAILURE));
    };
    xhr.onabort = () => {
      cleanup();
      resolve(aborted());
    };

    options.signal?.addEventListener("abort", onAbort, { once: true });
    xhr.open("POST", signature.uploadUrl);
    xhr.send(buildUploadForm(file, signature));
  });
}

async function uploadVideo(file: File, options: UploadVideoOptions): Promise<UploadVideoResult> {
  if (options.signal?.aborted) return aborted();

  const signed = await apiRequest<VideoUploadSignature>("/admin/media/video-signature", {
    method: "POST",
  });
  if (!signed.ok) return fail(toFormErrors(signed).formError ?? GENERIC_FAILURE);
  if (options.signal?.aborted) return aborted();
  if (!isCloudinaryUrl(signed.data.uploadUrl)) return fail(GENERIC_FAILURE);

  const sent = await sendToCloudinary(file, signed.data, options);
  if (sent !== "uploaded") return sent;

  const registered = await apiRequest<MediaRecord>("/admin/media/videos", {
    method: "POST",
    json: { publicId: signed.data.publicId },
  });
  if (!registered.ok) return fail(toFormErrors(registered).formError ?? GENERIC_FAILURE);
  return { ok: true, record: registered.data };
}

export { uploadVideo };
export type { UploadVideoOptions, UploadVideoResult, XhrLike };
