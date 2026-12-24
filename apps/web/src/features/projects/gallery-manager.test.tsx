// @vitest-environment jsdom
import type { AdminProject, MediaItem } from "@chonna/shared";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { ApiResult } from "@/lib/client/api";

const apiRequest =
  vi.fn<
    (path: string, options?: { method?: string; json?: unknown }) => Promise<ApiResult<unknown>>
  >();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: { method?: string; json?: unknown }) =>
    apiRequest(path, options),
}));

import { GalleryManager } from "./gallery-manager";

const PROJECT_ID = "a".repeat(24);
function link(n: number): MediaItem {
  return {
    id: String(n).padStart(24, "0"),
    type: "link",
    asset: null,
    url: `https://sitio.com/${n}`,
    label: `Enlace ${n}`,
  };
}
function fail(status: number, code?: string): ApiResult<never> {
  return { ok: false, status, code, errors: undefined, message: undefined } as ApiResult<never>;
}
const projectWith = (gallery: MediaItem[]) =>
  ({ id: PROJECT_ID, gallery }) as unknown as AdminProject;

const onProject = vi.fn();
const onStale = vi.fn();
function setup(items: MediaItem[]) {
  render(
    <ToastProvider>
      <GalleryManager
        projectId={PROJECT_ID}
        items={items}
        onProject={onProject}
        onStale={onStale}
      />
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  apiRequest.mockReset();
  onProject.mockReset();
  onStale.mockReset();
});

describe("GalleryManager", () => {
  it("adds a link with its label", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: projectWith([link(1)]), meta: undefined });
    const user = setup([]);
    await user.click(screen.getByRole("button", { name: "Agregar enlace" }));
    await user.type(screen.getByLabelText("Dirección"), "https://youtu.be/abc");
    await user.type(screen.getByLabelText(/Texto del enlace/), "Video completo");
    await user.click(screen.getByRole("button", { name: "Agregar a la galería" }));
    await waitFor(() => expect(onProject).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith(`/admin/projects/${PROJECT_ID}/gallery`, {
      method: "POST",
      json: { type: "link", url: "https://youtu.be/abc", label: "Video completo" },
    });
  });

  it("refuses a link that is not https without calling the API", async () => {
    const user = setup([]);
    await user.click(screen.getByRole("button", { name: "Agregar enlace" }));
    await user.type(screen.getByLabelText("Dirección"), "http://sitio.com");
    await user.click(screen.getByRole("button", { name: "Agregar a la galería" }));
    expect(await screen.findByText(/empiece con https/)).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("at 30 items it explains the limit and offers no way to add", () => {
    setup(Array.from({ length: 30 }, (_, index) => link(index + 1)));
    expect(screen.getByText(/La galería está llena \(máximo 30 elementos\)/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar enlace" })).not.toBeInTheDocument();
  });

  it("shows GALLERY_FULL from the API inline in the adder", async () => {
    apiRequest.mockResolvedValueOnce(fail(409, "GALLERY_FULL"));
    const user = setup([link(1)]);
    await user.click(screen.getByRole("button", { name: "Agregar enlace" }));
    await user.type(screen.getByLabelText("Dirección"), "https://sitio.com/x");
    await user.click(screen.getByRole("button", { name: "Agregar a la galería" }));
    expect(await screen.findByText(/La galería está llena/)).toBeInTheDocument();
  });

  it("reorders with the buttons and saves the full permutation", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: projectWith([link(2), link(1)]),
      meta: undefined,
    });
    const user = setup([link(1), link(2)]);
    expect(screen.queryByRole("button", { name: "Guardar orden" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bajar Enlace 1" }));
    expect(screen.getByRole("button", { name: "Quitar Enlace 1" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Guardar orden" }));
    await waitFor(() => expect(onProject).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith(`/admin/projects/${PROJECT_ID}/gallery/order`, {
      method: "PATCH",
      json: { ids: [link(2).id, link(1).id] },
    });
  });

  it("on ORDER_MISMATCH tells the person and asks for a reload", async () => {
    apiRequest.mockResolvedValueOnce(fail(409, "ORDER_MISMATCH"));
    const user = setup([link(1), link(2)]);
    await user.click(screen.getByRole("button", { name: "Bajar Enlace 1" }));
    await user.click(screen.getByRole("button", { name: "Guardar orden" }));
    expect(await screen.findByText(/La lista cambió mientras la editabas/)).toBeInTheDocument();
    expect(onStale).toHaveBeenCalled();
  });

  it("removes an item only after confirming", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: projectWith([]), meta: undefined });
    const user = setup([link(1)]);
    await user.click(screen.getByRole("button", { name: "Quitar Enlace 1" }));
    expect(apiRequest).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Quitar" }),
    );
    await waitFor(() => expect(onProject).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith(`/admin/projects/${PROJECT_ID}/gallery/${link(1).id}`, {
      method: "DELETE",
    });
  });

  it("moves focus to the next «Quitar», or to «Agregar imagen» after the last one", async () => {
    function Harness() {
      const [items, setItems] = useState([link(1), link(2)]);
      return (
        <ToastProvider>
          <GalleryManager
            projectId={PROJECT_ID}
            items={items}
            onProject={(project) => setItems(project.gallery)}
            onStale={onStale}
          />
        </ToastProvider>
      );
    }
    apiRequest.mockResolvedValueOnce({ ok: true, data: projectWith([link(2)]), meta: undefined });
    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Quitar Enlace 1" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Quitar" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Quitar Enlace 2" })).toHaveFocus(),
    );

    apiRequest.mockResolvedValueOnce({ ok: true, data: projectWith([]), meta: undefined });
    await user.click(screen.getByRole("button", { name: "Quitar Enlace 2" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Quitar" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Agregar imagen" })).toHaveFocus(),
    );
  });
});
