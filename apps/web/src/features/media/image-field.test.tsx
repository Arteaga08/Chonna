// @vitest-environment jsdom
import type { MediaAsset } from "@chonna/shared";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/client/api";
import type { ImageChange } from "./image-change";

const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { ImageField } from "./image-field";

const existing: MediaAsset = {
  publicId: "p",
  resourceType: "image",
  url: "https://res.cloudinary.com/x/a.webp",
  width: 1600,
  height: 1000,
  format: "webp",
  bytes: 1,
  duration: null,
  alt: "Fachada vieja",
};

function Harness({
  initial = { kind: "unchanged" } as ImageChange,
  current = existing as MediaAsset | null,
  onChangeSpy,
}: {
  initial?: ImageChange;
  current?: MediaAsset | null;
  onChangeSpy?: (c: ImageChange) => void;
}) {
  const [change, setChange] = useState<ImageChange>(initial);
  return (
    <ImageField
      label="Portada"
      folder="services"
      existing={current}
      altFallbackLabel="el título"
      altFallback="Portada de Campaña"
      change={change}
      onChange={(next) => {
        setChange(next);
        onChangeSpy?.(next);
      }}
    />
  );
}

function pick(file: File) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  return userEvent.setup({ applyAccept: false }).upload(input, file);
}

beforeEach(() => apiRequest.mockReset());

describe("ImageField", () => {
  it("shows the current image and its alt, read-only", () => {
    render(<Harness />);
    expect(screen.getByRole("img")).toHaveAttribute("src", existing.url);
    expect(screen.getByText("Fachada vieja")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reemplazar imagen" })).toBeInTheDocument();
  });

  it("rejects a wrong file inline without calling the API", async () => {
    render(<Harness current={null} />);
    await pick(new File(["x"], "a.gif", { type: "image/gif" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Usa una imagen JPG, PNG o WEBP.");
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("uploads, then asks for the alt text", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: { id: "m1", url: "https://res.cloudinary.com/x/new.webp" },
      meta: undefined,
    });
    const spy = vi.fn();
    render(<Harness onChangeSpy={spy} />);
    await pick(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({
        kind: "new",
        mediaId: "m1",
        alt: "",
        previewUrl: "https://res.cloudinary.com/x/new.webp",
        resourceType: "image",
      }),
    );
    expect(await screen.findByLabelText("Texto alternativo (opcional)")).toBeInTheDocument();
    expect(screen.getByText(/Si lo dejas vacío usaremos el título/)).toBeInTheDocument();
  });

  it("falls back to the derived alt for a saved image without text", () => {
    render(<Harness current={{ ...existing, alt: "" }} />);
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Portada de Campaña");
    expect(screen.getByText(/ninguno \(usamos el título\)/)).toBeInTheDocument();
  });

  it("shows an upload failure in plain language", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: "MEDIA_INVALID_FILE",
      errors: undefined,
      message: "x",
    });
    render(<Harness current={null} />);
    await pick(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no pudimos leer ese archivo/i);
  });

  it("discarding a new upload deletes it from the registry and goes back", async () => {
    apiRequest.mockResolvedValue({ ok: true, data: null, meta: undefined });
    const user = userEvent.setup();
    render(
      <Harness
        initial={{
          kind: "new",
          mediaId: "m9",
          alt: "",
          previewUrl: "https://res.cloudinary.com/x/n.webp",
          resourceType: "image",
        }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Descartar imagen nueva" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/media/m9", { method: "DELETE" });
    expect(screen.getByRole("img")).toHaveAttribute("src", existing.url);
  });

  it("removes and restores the existing image", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Quitar imagen" }));
    expect(screen.getByText("Se quitará al guardar")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(screen.getByRole("img")).toBeInTheDocument();
  });
});
