// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/client/api";

const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { GalleryAdder } from "./gallery-adder";

beforeEach(() => {
  apiRequest.mockReset();
  apiRequest.mockResolvedValue({
    ok: true,
    data: { id: "m1", url: "https://res.cloudinary.com/x/a.webp" },
    meta: undefined,
  });
});

async function uploadDraft(onAdd: () => Promise<string | undefined>) {
  const view = render(<GalleryAdder disabled={false} onAdd={onAdd} />);
  const user = userEvent.setup({ applyAccept: false });
  await user.click(screen.getByRole("button", { name: "Agregar imagen" }));
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, new File(["x"], "a.jpg", { type: "image/jpeg" }));
  await screen.findByLabelText("Texto alternativo (opcional)");
  apiRequest.mockClear();
  return { view, user };
}

describe("GalleryAdder", () => {
  it("deletes an uploaded draft that was never added when the screen goes away", async () => {
    const { view } = await uploadDraft(() => Promise.resolve(undefined));
    view.unmount();
    expect(apiRequest).toHaveBeenCalledWith("/admin/media/m1", { method: "DELETE" });
  });

  it("adds without alt text (it is optional)", async () => {
    const onAdd = vi.fn(() => Promise.resolve(undefined));
    const { user } = await uploadDraft(onAdd);
    await user.click(screen.getByRole("button", { name: "Agregar a la galería" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ alt: "" })));
  });

  it("does not delete the file while it is being added", async () => {
    let finish: (value: string | undefined) => void = () => undefined;
    const onAdd = () => new Promise<string | undefined>((resolve) => (finish = resolve));
    const { view, user } = await uploadDraft(onAdd);
    await user.click(screen.getByRole("button", { name: "Agregar a la galería" }));
    view.unmount();
    expect(apiRequest).not.toHaveBeenCalled();
    finish(undefined);
  });

  it("deletes a file whose upload finishes after the screen went away", async () => {
    let finish: (value: ApiResult<unknown>) => void = () => undefined;
    apiRequest.mockReset();
    apiRequest.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const view = render(<GalleryAdder disabled={false} onAdd={() => Promise.resolve(undefined)} />);
    const user = userEvent.setup({ applyAccept: false });
    await user.click(screen.getByRole("button", { name: "Agregar imagen" }));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["x"], "a.jpg", { type: "image/jpeg" }));
    view.unmount();
    apiRequest.mockResolvedValue({ ok: true, data: null, meta: undefined });
    finish({
      ok: true,
      data: { id: "m9", url: "https://res.cloudinary.com/x/b.webp" },
      meta: undefined,
    });
    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith("/admin/media/m9", { method: "DELETE" }),
    );
  });
});
