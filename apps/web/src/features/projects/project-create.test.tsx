// @vitest-environment jsdom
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
const apiRequest = vi.fn<(path: string, options?: unknown) => Promise<ApiResult<unknown>>>();
vi.mock("@/lib/client/api", () => ({
  apiRequest: (path: string, options?: unknown) => apiRequest(path, options),
}));

import { ProjectCreate } from "./project-create";

function setup() {
  render(
    <ToastProvider>
      <NavigationGuardProvider>
        <ProjectCreate services={[]} />
      </NavigationGuardProvider>
    </ToastProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  apiRequest.mockReset();
  push.mockReset();
  refresh.mockReset();
  apiRequest.mockResolvedValue({ ok: true, data: { id: "a".repeat(24) }, meta: undefined });
});

describe("ProjectCreate", () => {
  it("opens the new project after creating it", async () => {
    const user = setup();
    await user.type(screen.getByLabelText(/Título/), "Campaña de verano");
    await user.click(screen.getByRole("button", { name: "Crear proyecto" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/projects/${"a".repeat(24)}`));
  });

  it("does not leave the button waiting if opening the project fails, nor allow a duplicate", async () => {
    push.mockImplementation(() => {
      throw new Error("navigation failed");
    });
    const user = setup();
    await user.type(screen.getByLabelText(/Título/), "Campaña de verano");
    await user.click(screen.getByRole("button", { name: "Crear proyecto" }));
    expect(await screen.findByText(/no pudimos abrirlo/)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Crear proyecto" });
    expect(button).not.toHaveAttribute("aria-busy");
    expect(button).toBeDisabled();
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });
});
