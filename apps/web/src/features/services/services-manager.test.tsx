// @vitest-environment jsdom
import type { AdminService } from "@chonna/shared";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { ApiResult } from "@/lib/client/api";

const refresh = vi.fn();
const router = { refresh, push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { ServicesManager } from "./services-manager";

function service(id: string, name: string, order: number, isActive = true): AdminService {
  return {
    id,
    name,
    slug: name.toLowerCase(),
    tagline: "",
    description: "",
    coverImage: null,
    order,
    isActive,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}
const SERVICES = [
  service("1", "Marketing", 0),
  service("2", "Branding", 1),
  service("3", "Web", 2),
];

function setup() {
  render(
    <ToastProvider>
      <ServicesManager services={SERVICES} />
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  apiRequest.mockReset();
  refresh.mockReset();
});

describe("ServicesManager", () => {
  it("shows a save bar after reordering and sends the full permutation", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: [SERVICES[1], SERVICES[0], SERVICES[2]],
      meta: undefined,
    });
    const user = setup();
    expect(screen.queryByRole("button", { name: "Guardar orden" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Subir Branding" }));
    await user.click(screen.getByRole("button", { name: "Guardar orden" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/services/order", {
      method: "PATCH",
      json: { ids: ["2", "1", "3"] },
    });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Guardar orden" })).not.toBeInTheDocument(),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("explains an order conflict inline and reloads", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: "ORDER_MISMATCH",
      errors: undefined,
      message: "x",
    });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Bajar Marketing" }));
    await user.click(screen.getByRole("button", { name: "Guardar orden" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/cambió mientras la editabas/i);
    expect(refresh).toHaveBeenCalled();
  });

  it("shows SERVICE_IN_USE next to the row and offers to deactivate instead", async () => {
    apiRequest
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        code: "SERVICE_IN_USE",
        errors: undefined,
        message: "x",
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { ...SERVICES[0], isActive: false },
        meta: undefined,
      });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Eliminar Marketing" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Eliminar" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/está en uso/i);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: "Desactivar en su lugar" }));
    expect(apiRequest).toHaveBeenLastCalledWith("/admin/services/1", {
      method: "PATCH",
      json: { isActive: false },
    });
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("removes a deleted service from the list", async () => {
    apiRequest.mockResolvedValueOnce({ ok: true, data: null, meta: undefined });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Eliminar Web" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Eliminar" }),
    );
    await waitFor(() => expect(screen.queryByText("Web")).not.toBeInTheDocument());
  });

  it("toggles visibility with a switch", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: { ...SERVICES[1], isActive: false },
      meta: undefined,
    });
    const user = setup();
    await user.click(screen.getByRole("switch", { name: "Branding: visible en el sitio" }));
    expect(apiRequest).toHaveBeenCalledWith("/admin/services/2", {
      method: "PATCH",
      json: { isActive: false },
    });
    expect(await screen.findByText("Oculto")).toBeInTheDocument();
  });
});
