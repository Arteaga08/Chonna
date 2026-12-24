// @vitest-environment jsdom
import type { ContactSettings } from "@chonna/shared";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiResult } from "@/lib/client/api";
import { ToastProvider } from "@/components/ui/toast";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { ContactForm } from "./contact-form";

const stored: ContactSettings = {
  whatsapp: "526181234567",
  email: "hola@chonna.mx",
  instagram: null,
  tiktok: null,
  facebook: null,
  linkedin: null,
};

function setup() {
  render(
    <ToastProvider>
      <ContactForm initial={stored} />
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  apiRequest.mockReset();
  refresh.mockReset();
});

describe("ContactForm", () => {
  it("keeps the save button disabled until something changes", async () => {
    const user = setup();
    const save = screen.getByRole("button", { name: "Guardar cambios" });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText("TikTok"), "https://tiktok.com/@chonna.ec");
    expect(save).toBeEnabled();
  });

  it("sends only the changed field and confirms", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: { contact: { ...stored, tiktok: "https://tiktok.com/@chonna.ec" } },
      meta: undefined,
    });
    const user = setup();
    await user.type(screen.getByLabelText("TikTok"), "https://tiktok.com/@chonna.ec");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/settings/contact", {
      method: "PATCH",
      json: { tiktok: "https://tiktok.com/@chonna.ec" },
    });
    expect(await screen.findByText("Datos de contacto guardados")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
  });

  it("clears a field by sending null", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: { contact: { ...stored, email: null } },
      meta: undefined,
    });
    const user = setup();
    await user.clear(screen.getByLabelText("Correo de contacto"));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/settings/contact", {
      method: "PATCH",
      json: { email: null },
    });
  });

  it("shows the API's field error inline, next to the field", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: "VALIDATION_FAILED",
      errors: { instagram: "El enlace de Instagram debe empezar con https://" },
      message: "Datos inválidos",
    });
    const user = setup();
    await user.type(screen.getByLabelText("Instagram"), "instagram.com/chonna");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Instagram")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(
      screen.getByText("El enlace de Instagram debe empezar con https://"),
    ).toBeInTheDocument();
  });

  it("never shows a raw server message when saving fails with a 500", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: undefined,
      errors: undefined,
      message: "MongoServerError: boom",
    });
    const user = setup();
    await user.type(screen.getByLabelText("TikTok"), "https://tiktok.com/@x");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findByText("No pudimos guardar los cambios, intenta de nuevo"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Mongo/)).not.toBeInTheDocument();
  });
});
