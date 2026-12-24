import type { MediaRecord, VideoUploadSignature } from "@chonna/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/client/api";

const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { uploadVideo, type XhrLike } from "./upload-video";

const signature: VideoUploadSignature = {
  uploadUrl: "https://api.cloudinary.com/v1_1/chonna/video/upload",
  cloudName: "chonna",
  apiKey: "key123",
  timestamp: 1766520000,
  signature: "sig456",
  publicId: "chonna/development/projects/videos/abc",
  overwrite: false,
  allowedFormats: "mp4,mov,webm",
  maxBytes: 100 * 1024 * 1024,
  maxDurationSeconds: 180,
};
const record = {
  id: "m1",
  publicId: signature.publicId,
  url: "https://res.cloudinary.com/x/v.mp4",
} as MediaRecord;

class FakeXhr implements XhrLike {
  static last: FakeXhr;
  upload: {
    onprogress:
      ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null;
  } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  status = 0;
  responseText = "";
  timeout = 0;
  method = "";
  url = "";
  body: FormData | null = null;
  aborted = false;
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  send(body: FormData) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
  finish(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
}

const file = new File(["video"], "reel.mp4", { type: "video/mp4" });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => apiRequest.mockReset());

describe("uploadVideo", () => {
  it("signs, uploads straight to Cloudinary with exactly the signed fields, then registers", async () => {
    apiRequest
      .mockResolvedValueOnce({ ok: true, data: signature, meta: undefined })
      .mockResolvedValueOnce({ ok: true, data: record, meta: undefined });
    const progress = vi.fn();
    const promise = uploadVideo(file, { onProgress: progress, createXhr: () => new FakeXhr() });
    await flush();

    const xhr = FakeXhr.last;
    expect(apiRequest).toHaveBeenNthCalledWith(1, "/admin/media/video-signature", {
      method: "POST",
    });
    expect(xhr.method).toBe("POST");
    expect(xhr.url).toBe(signature.uploadUrl);
    const sent = Object.fromEntries((xhr.body as FormData).entries());
    expect(Object.keys(sent).sort()).toEqual([
      "allowed_formats",
      "api_key",
      "file",
      "overwrite",
      "public_id",
      "signature",
      "timestamp",
    ]);
    expect(sent).toMatchObject({
      api_key: "key123",
      timestamp: "1766520000",
      signature: "sig456",
      public_id: signature.publicId,
      allowed_formats: "mp4,mov,webm",
      overwrite: "false",
    });

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 25, total: 100 });
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 100, total: 100 });
    xhr.finish(200, { public_id: signature.publicId });

    expect(await promise).toEqual({ ok: true, record });
    expect(progress).toHaveBeenCalledWith(25);
    expect(progress).toHaveBeenCalledWith(100);
    expect(apiRequest).toHaveBeenNthCalledWith(2, "/admin/media/videos", {
      method: "POST",
      json: { publicId: signature.publicId },
    });
  });

  it("refuses to send the file anywhere but Cloudinary", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: { ...signature, uploadUrl: "https://evil.example/upload" },
      meta: undefined,
    });
    const createXhr = vi.fn();
    const result = await uploadVideo(file, { onProgress: vi.fn(), createXhr });
    expect(result).toMatchObject({ ok: false, aborted: false });
    expect(createXhr).not.toHaveBeenCalled();
  });

  it("stops when the signature call fails, with a plain message", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 503,
      code: "MEDIA_NOT_CONFIGURED",
      errors: undefined,
      message: "x",
    });
    const result = await uploadVideo(file, { onProgress: vi.fn(), createXhr: () => new FakeXhr() });
    expect(result).toMatchObject({ ok: false, aborted: false });
    expect(!result.ok && result.message).toMatch(/no está disponible/i);
  });

  it("translates a Cloudinary rejection into plain words and never registers", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: signature, meta: undefined });
    const promise = uploadVideo(file, { onProgress: vi.fn(), createXhr: () => new FakeXhr() });
    await flush();
    FakeXhr.last.finish(400, {
      error: { message: "Invalid Signature abc. String to sign - 'xyz'" },
    });
    const result = await promise;
    expect(result).toMatchObject({ ok: false, aborted: false });
    expect(!result.ok && result.message).toBe("No pudimos subir el video. Intenta de nuevo.");
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it("reports a dropped connection", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: signature, meta: undefined });
    const promise = uploadVideo(file, { onProgress: vi.fn(), createXhr: () => new FakeXhr() });
    await flush();
    FakeXhr.last.onerror?.();
    const result = await promise;
    expect(!result.ok && result.message).toMatch(/conexión/i);
  });

  it("cancels on abort and never registers", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: signature, meta: undefined });
    const controller = new AbortController();
    const promise = uploadVideo(file, {
      onProgress: vi.fn(),
      createXhr: () => new FakeXhr(),
      signal: controller.signal,
    });
    await flush();
    controller.abort();
    expect(FakeXhr.last.aborted).toBe(true);
    expect(await promise).toMatchObject({ ok: false, aborted: true });
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it("does not start when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await uploadVideo(file, {
      onProgress: vi.fn(),
      createXhr: () => new FakeXhr(),
      signal: controller.signal,
    });
    expect(result).toMatchObject({ ok: false, aborted: true });
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("maps a failed registration (verification) to the API's friendly message", async () => {
    apiRequest
      .mockResolvedValueOnce({ ok: true, data: signature, meta: undefined })
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        code: "MEDIA_VERIFICATION_FAILED",
        errors: undefined,
        message: "x",
      });
    const promise = uploadVideo(file, { onProgress: vi.fn(), createXhr: () => new FakeXhr() });
    await flush();
    FakeXhr.last.finish(200, {});
    const result = await promise;
    expect(!result.ok && result.message).toMatch(/verificar el video/i);
  });
});
