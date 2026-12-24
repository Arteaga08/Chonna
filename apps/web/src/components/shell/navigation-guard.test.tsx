// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { GuardedLink, NavigationGuardProvider, useReportDirty } from "./navigation-guard";

function Dirty({ dirty }: { dirty: boolean }) {
  useReportDirty(dirty);
  return null;
}

function Screen({ dirty }: { dirty: boolean }) {
  return (
    <NavigationGuardProvider>
      <Dirty dirty={dirty} />
      <GuardedLink href="/admin/services">Servicios</GuardedLink>
    </NavigationGuardProvider>
  );
}

describe("navigation guard", () => {
  it("lets the link through when nothing is unsaved", async () => {
    push.mockReset();
    const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    render(
      <NavigationGuardProvider>
        <GuardedLink href="/admin/services" onClick={onClick}>
          Servicios
        </GuardedLink>
      </NavigationGuardProvider>,
    );
    await userEvent.setup().click(screen.getByRole("link", { name: "Servicios" }));
    expect(onClick).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before leaving with unsaved changes, and stays on cancel", async () => {
    push.mockReset();
    const user = userEvent.setup();
    render(<Screen dirty />);
    await user.click(screen.getByRole("link", { name: "Servicios" }));
    const dialog = screen.getByRole("alertdialog", { name: "¿Salir sin guardar?" });
    expect(dialog).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("navigates once the person confirms", async () => {
    push.mockReset();
    const user = userEvent.setup();
    render(<Screen dirty />);
    await user.click(screen.getByRole("link", { name: "Servicios" }));
    await user.click(screen.getByRole("button", { name: "Salir sin guardar" }));
    expect(push).toHaveBeenCalledWith("/admin/services");
  });

  it("does not intercept modified clicks (new tab) and stops guarding when the screen unmounts", async () => {
    push.mockReset();
    const user = userEvent.setup();
    const { rerender } = render(<Screen dirty />);
    await user.keyboard("{Control>}");
    await user.click(screen.getByRole("link", { name: "Servicios" }));
    await user.keyboard("{/Control}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    rerender(
      <NavigationGuardProvider>
        <GuardedLink href="/admin/services" onClick={(event) => event.preventDefault()}>
          Servicios
        </GuardedLink>
      </NavigationGuardProvider>,
    );
    await user.click(screen.getByRole("link", { name: "Servicios" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
