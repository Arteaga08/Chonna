import type { MediaRecord } from "@chonna/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/client/api";

const apiRequest =
  vi.fn<
    (
      path: string,
      options?: { formData?: FormData; method?: string },
    ) => Promise<ApiResult<unknown>>
  >();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: { formData?: FormData; method?: string }) =>
    apiRequest(path, options),
}));

import { deleteMediaQuietly, uploadImage } from "./upload-image";

const record = { id: "m1", url: "https://res.cloudinary.com/x/a.webp" } as MediaRecord;

beforeEach(() => apiRequest.mockReset());

describe("uploadImage", () => {
  it("posts the file and folder as multipart and returns the record", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: record, meta: undefined });
    const file = new File(["x"], "portada.jpg", { type: "image/jpeg" });

    const result = await uploadImage(file, "services");

    expect(result).toEqual({ ok: true, data: record, meta: undefined });
    const [path, options] = apiRequest.mock.calls[0]!;
    expect(path).toBe("/admin/media/images");
    expect(options?.method).toBe("POST");
    expect(options?.formData?.get("folder")).toBe("services");
    expect((options?.formData?.get("file") as File).name).toBe("portada.jpg");
  });

  it("passes failures through untouched for the form to map", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: "MEDIA_INVALID_FILE",
      errors: undefined,
      message: "x",
    });
    expect(await uploadImage(new File(["x"], "a.jpg"), "projects")).toMatchObject({
      ok: false,
      code: "MEDIA_INVALID_FILE",
    });
  });
});

describe("deleteMediaQuietly", () => {
  it("deletes best-effort and never throws, even when the call fails", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: "MEDIA_IN_USE",
      errors: undefined,
      message: undefined,
    });
    await expect(deleteMediaQuietly("m1")).resolves.toBeUndefined();
    expect(apiRequest).toHaveBeenCalledWith("/admin/media/m1", { method: "DELETE" });
  });
});
