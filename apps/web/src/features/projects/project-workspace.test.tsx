// @vitest-environment jsdom
import type { AdminProject } from "@chonna/shared";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationGuardProvider } from "@/components/shell/navigation-guard";
import { ToastProvider } from "@/components/ui/toast";
import type { ApiResult } from "@/lib/client/api";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const apiRequest =
  vi.fn<
    (path: string, options?: { method?: string; json?: unknown }) => Promise<ApiResult<unknown>>
  >();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: { method?: string; json?: unknown }) =>
    apiRequest(path, options),
}));

import { ProjectWorkspace } from "./project-workspace";

const ID = "a".repeat(24);
const draft: AdminProject = {
  id: ID,
  slug: "tacos",
  title: "Tacos Don Pepe",
  services: [],
  client: { name: "", logo: null },
  year: null,
  summary: "",
  challenge: "",
  solution: "",
  results: "",
  metrics: [],
  cover: null,
  gallery: [],
  externalUrl: null,
  status: "draft",
  featured: false,
  publishedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const services = [
  { id: "b".repeat(24), name: "UGC", isActive: true },
  { id: "c".repeat(24), name: "Branding", isActive: false },
];

function fail(status: number, extra: Record<string, unknown> = {}): ApiResult<never> {
  return {
    ok: false,
    status,
    code: undefined,
    errors: undefined,
    message: undefined,
    ...extra,
  } as ApiResult<never>;
}
function ok<T>(data: T): ApiResult<T> {
  return { ok: true, data, meta: undefined };
}

function setup(project: AdminProject = draft) {
  render(
    <ToastProvider>
      <NavigationGuardProvider>
        <ProjectWorkspace initialProject={project} services={services} />
      </NavigationGuardProvider>
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  apiRequest.mockReset();
  push.mockReset();
  refresh.mockReset();
});

describe("ProjectWorkspace", () => {
  it("keeps «Publicar» disabled while there are unsaved edits", async () => {
    const user = setup();
    expect(screen.getByRole("button", { name: "Publicar" })).toBeEnabled();
    await user.type(screen.getByLabelText(/Cliente/), "Don Pepe");
    expect(screen.getByRole("button", { name: "Publicar" })).toBeDisabled();
    expect(screen.getByText("Guarda los cambios para poder publicar.")).toBeInTheDocument();
  });

  it("maps a 422 on publish to the missing fields, with links to their sections", async () => {
    apiRequest.mockResolvedValueOnce(
      fail(422, {
        code: "PROJECT_NOT_PUBLISHABLE",
        errors: {
          year: "Agrega el año",
          cover: "Agrega una portada",
          summary: "Agrega un resumen",
        },
      }),
    );
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Publicar" }));
    const alert = await screen.findByText("Revisa estos campos");
    expect(alert).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Datos" })).toHaveAttribute("href", "#datos");
    expect(screen.getByRole("link", { name: "Caso" })).toHaveAttribute("href", "#caso");
    expect(screen.getByRole("link", { name: "Imágenes" })).toHaveAttribute("href", "#imagenes");
    expect(screen.getByLabelText("Año")).toHaveAccessibleDescription(/Agrega el año/);
  });

  it("publishes and shows the new status", async () => {
    apiRequest.mockResolvedValueOnce(ok({ ...draft, status: "published" }));
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Publicar" }));
    await waitFor(() => expect(screen.getByText("Visible en el sitio.")).toBeInTheDocument());
    expect(apiRequest).toHaveBeenCalledWith(`/admin/projects/${ID}/publish`, { method: "POST" });
    expect(screen.queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();
  });

  it("on a 409 while saving, keeps what was typed and only reloads when asked", async () => {
    apiRequest.mockResolvedValueOnce(fail(409, { code: "INVALID_STATUS_TRANSITION" }));
    const user = setup();
    await user.type(screen.getByLabelText(/Cliente/), "Don Pepe");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findByText(
        "Este proyecto cambió mientras lo editabas. Tus cambios siguen aquí.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Cliente/)).toHaveValue("Don Pepe");
    expect(apiRequest).toHaveBeenCalledTimes(1);

    apiRequest.mockResolvedValueOnce(
      ok({ ...draft, client: { name: "Otro cliente", logo: null }, status: "published" }),
    );
    await user.click(screen.getByRole("button", { name: "Ver la versión actual" }));
    await waitFor(() => expect(screen.getByLabelText(/Cliente/)).toHaveValue("Otro cliente"));
    expect(apiRequest).toHaveBeenLastCalledWith(`/admin/projects/${ID}`, undefined);
  });

  it("shows field errors from a failed save on their fields", async () => {
    apiRequest.mockResolvedValueOnce(
      fail(400, {
        code: "VALIDATION_FAILED",
        errors: { externalUrl: "El enlace externo debe empezar con https://" },
      }),
    );
    const user = setup();
    await user.type(screen.getByLabelText("Enlace externo"), "http://sitio.com");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findAllByText("El enlace externo debe empezar con https://"),
    ).not.toHaveLength(0);
  });

  it("blocks an invalid year before calling the API", async () => {
    const user = setup();
    await user.type(screen.getByLabelText("Año"), "20x");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(
      await screen.findAllByText("Escribe un año de cuatro dígitos, por ejemplo 2025"),
    ).not.toHaveLength(0);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("archives only after confirming, and deletes back to the list", async () => {
    apiRequest.mockResolvedValueOnce(ok({ ...draft, status: "archived" }));
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Archivar" }));
    expect(apiRequest).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("button", { name: "Archivar" }).at(-1)!);
    await waitFor(() =>
      expect(screen.getByText("Archivado: no se ve en el sitio.")).toBeInTheDocument(),
    );

    apiRequest.mockResolvedValueOnce(ok(null));
    await user.click(screen.getByRole("button", { name: "Eliminar" }));
    await user.click(screen.getAllByRole("button", { name: "Eliminar" }).at(-1)!);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/projects"));
  });

  it("marks hidden services in the options", async () => {
    const user = setup();
    await user.click(screen.getByRole("combobox", { name: /Servicios/ }));
    expect(await screen.findByRole("option", { name: /Branding \(oculto\)/ })).toBeInTheDocument();
  });

  it("keeps what was typed when a status call turns out to be stale", async () => {
    apiRequest.mockResolvedValueOnce(fail(409, { code: "INVALID_STATUS_TRANSITION" }));
    apiRequest.mockResolvedValueOnce(ok({ ...draft, status: "archived" }));
    const user = setup();
    await user.type(screen.getByLabelText(/Cliente/), "Don Pepe");
    await user.click(screen.getByRole("button", { name: "Archivar" }));
    await user.click(screen.getAllByRole("button", { name: "Archivar" }).at(-1)!);
    await waitFor(() =>
      expect(screen.getByText("Archivado: no se ve en el sitio.")).toBeInTheDocument(),
    );
    expect(screen.getByLabelText(/Cliente/)).toHaveValue("Don Pepe");
  });

  it("asks before leaving with unsaved changes", async () => {
    const user = setup();
    expect(screen.getByRole("link", { name: "Cancelar" })).toHaveAttribute(
      "href",
      "/admin/projects",
    );
    await user.type(screen.getByLabelText(/Cliente/), "Don Pepe");
    await user.click(screen.getByRole("link", { name: "Cancelar" }));
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Salir sin guardar" }));
    expect(push).toHaveBeenCalledWith("/admin/projects");
  });

  it("drops stale metric errors when a row is removed, and focuses the next «Quitar»", async () => {
    apiRequest.mockResolvedValueOnce(
      fail(400, {
        code: "VALIDATION_FAILED",
        errors: { "metrics.1.value": "Falta el valor" },
      }),
    );
    const user = setup();
    for (let n = 0; n < 3; n += 1) {
      await user.click(screen.getByRole("button", { name: "Agregar métrica" }));
    }
    const names = screen.getAllByLabelText("Nombre");
    await user.type(names[0]!, "Alcance");
    await user.type(names[1]!, "Ventas");
    await user.type(names[2]!, "Visitas");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect((await screen.findAllByText("Falta el valor")).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Quitar la métrica 1" }));
    expect(screen.queryAllByText("Falta el valor")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Quitar la métrica 1" })).toHaveFocus();
  });

  it("announces a field error once: the summary is the live region", async () => {
    apiRequest.mockResolvedValueOnce(
      fail(400, {
        code: "VALIDATION_FAILED",
        errors: { externalUrl: "Debe empezar con https://" },
      }),
    );
    const user = setup();
    await user.type(screen.getByLabelText("Enlace externo"), "http://sitio.com");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await screen.findByText("Revisa estos campos");
    const announcing = screen
      .getAllByRole("alert")
      .filter((node) => node.textContent?.includes("Debe empezar con https://"));
    expect(announcing).toHaveLength(1);
    expect(announcing[0]).toHaveTextContent("Revisa estos campos");
    // The generic form message would repeat the summary: it is not a second live region.
    expect(screen.queryByRole("alert", { name: /Revisa los campos marcados/ })).toBeNull();
    expect(screen.getByText("Revisa los campos marcados.").closest("[role=alert]")).toBeNull();
  });

  it("returns focus to the summary when the same errors come back on a new attempt", async () => {
    const failure = () =>
      fail(400, {
        code: "VALIDATION_FAILED",
        errors: { externalUrl: "Debe empezar con https://" },
      });
    apiRequest.mockResolvedValueOnce(failure()).mockResolvedValueOnce(failure());
    const user = setup();
    await user.type(screen.getByLabelText("Enlace externo"), "http://sitio.com");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    const summary = (await screen.findByText("Revisa estos campos")).closest("[role=alert]")!;
    await waitFor(() => expect(summary).toHaveFocus());
    await user.click(screen.getByLabelText("Enlace externo"));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByText("Revisa estos campos").closest("[role=alert]")).toHaveFocus(),
    );
  });
});
