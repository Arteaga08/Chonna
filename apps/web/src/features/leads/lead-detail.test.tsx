// @vitest-environment jsdom
import type { AdminLead } from "@chonna/shared";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { ApiResult } from "@/lib/client/api";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { LeadDetail } from "./lead-detail";

const lead: AdminLead = {
  id: "64b0c0ffee0123456789abcd",
  name: "Ana López",
  email: "ana@taqueria.mx",
  phone: "618 123 4567",
  company: "Taquería Lupita",
  service: { id: "s1", name: "Branding" },
  message: "Quiero una marca &lt;nueva&gt; para mi taquería.\nGracias.",
  status: "new",
  statusHistory: [],
  privacyAcceptedAt: "2026-12-20T18:00:00.000Z",
  createdAt: "2026-12-20T18:00:00.000Z",
  updatedAt: "2026-12-20T18:00:00.000Z",
};

function setup(value: AdminLead = lead) {
  render(
    <ToastProvider>
      <LeadDetail lead={value} />
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  apiRequest.mockReset();
  refresh.mockReset();
});

describe("LeadDetail", () => {
  it("shows the message without the API's HTML entities, as plain text", () => {
    setup();
    const message = screen.getByText(/Quiero una marca/);
    expect(message).toHaveTextContent("Quiero una marca <nueva> para mi taquería.");
    expect(message.querySelector("nueva")).toBeNull();
  });

  it("offers only the valid transition and applies it", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: true,
      data: { ...lead, status: "contacted" },
      meta: undefined,
    });
    const user = setup();
    expect(screen.queryByRole("button", { name: "Archivar" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Marcar como contactado" }));
    expect(apiRequest).toHaveBeenCalledWith(`/admin/leads/${lead.id}/status`, {
      method: "PATCH",
      json: { status: "contacted" },
    });
    expect(await screen.findByRole("button", { name: "Archivar" })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a conflict and reloads when someone else moved the lead first", async () => {
    apiRequest.mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: "INVALID_STATUS_TRANSITION",
      errors: undefined,
      message: "Transición inválida",
    });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Marcar como contactado" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/ya no es posible/i);
    expect(refresh).toHaveBeenCalled();
  });

  it("lists the history with who changed it, newest first", () => {
    setup({
      ...lead,
      status: "archived",
      statusHistory: [
        {
          from: "new",
          to: "contacted",
          changedAt: "2026-12-21T16:00:00.000Z",
          actor: { id: "u1", name: "Ana López Ruiz" },
        },
        { from: "contacted", to: "archived", changedAt: "2026-12-22T16:00:00.000Z", actor: null },
      ],
    });
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Contactado → Archivado");
    expect(items[0]).toHaveTextContent("Sistema");
    expect(items[1]).toHaveTextContent("Ana López Ruiz");
  });
});
