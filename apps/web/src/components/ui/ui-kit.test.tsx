// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Combobox } from "./combobox";
import { ConfirmDialog } from "./confirm-dialog";
import { DateField } from "./date-field";
import { Toggle } from "./toggle";

const OPTIONS = [
  { value: "marketing", label: "Marketing" },
  { value: "branding", label: "Branding" },
  { value: "web", label: "Desarrollo web" },
];

function SingleHarness({ onValue }: { onValue?: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <Combobox
      label="Servicio"
      options={OPTIONS}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue?.(next);
      }}
      placeholder="Elige un servicio"
    />
  );
}

describe("Combobox", () => {
  it("opens with the keyboard, moves with arrows and picks with Enter", async () => {
    const onValue = vi.fn();
    const user = userEvent.setup();
    render(<SingleHarness onValue={onValue} />);

    const trigger = screen.getByRole("combobox", { name: "Servicio" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    expect(onValue).toHaveBeenCalledWith("branding");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("Branding");
    expect(trigger).toHaveFocus();
  });

  it("closes with Escape without choosing", async () => {
    const onValue = vi.fn();
    const user = userEvent.setup();
    render(<SingleHarness onValue={onValue} />);
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onValue).not.toHaveBeenCalled();
  });

  it("selects with the mouse and jumps with type-ahead", async () => {
    const user = userEvent.setup();
    render(<SingleHarness />);
    const trigger = screen.getByRole("combobox");
    await user.click(trigger);
    await user.keyboard("d{Enter}");
    expect(trigger).toHaveTextContent("Desarrollo web");
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Marketing" }));
    expect(trigger).toHaveTextContent("Marketing");
  });

  it("toggles several options and stays open when multiple", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    function Multi() {
      const [value, setValue] = useState<string[]>([]);
      return (
        <Combobox
          multiple
          label="Servicios"
          options={OPTIONS}
          value={value}
          onChange={(next) => {
            setValue(next);
            onChange(next);
          }}
        />
      );
    }
    render(<Multi />);
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "Marketing" }));
    await user.click(screen.getByRole("option", { name: "Branding" }));
    expect(onChange).toHaveBeenLastCalledWith(["marketing", "branding"]);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Marketing" }));
    expect(onChange).toHaveBeenLastCalledWith(["branding"]);
  });

  it("shows the field error next to the control", () => {
    render(
      <Combobox
        label="Servicio"
        options={OPTIONS}
        value=""
        onChange={() => {}}
        error="Elige al menos un servicio"
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Elige al menos un servicio");
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("DateField", () => {
  function Harness({ initial = "" }: { initial?: string }) {
    const [value, setValue] = useState(initial);
    return <DateField label="Desde" value={value} onChange={setValue} />;
  }

  it("shows the date as dd/mm/yyyy and an example placeholder when empty", () => {
    const { rerender } = render(<DateField label="Desde" value="" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Desde" })).toHaveTextContent("15/03/2026");
    rerender(<DateField label="Desde" value="2026-12-23" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Desde" })).toHaveTextContent("23/12/2026");
  });

  it("moves by day with the arrows and picks with Enter", async () => {
    const user = userEvent.setup();
    render(<Harness initial="2026-12-23" />);
    await user.click(screen.getByRole("button", { name: "Desde" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}{ArrowDown}{Enter}");
    expect(screen.getByRole("button", { name: "Desde" })).toHaveTextContent("31/12/2026");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("goes to the next month with PageDown and closes with Escape", async () => {
    const user = userEvent.setup();
    render(<Harness initial="2026-12-15" />);
    await user.click(screen.getByRole("button", { name: "Desde" }));
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("grid")).toHaveAccessibleName("enero de 2027");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clears the value", async () => {
    const user = userEvent.setup();
    render(<Harness initial="2026-12-23" />);
    await user.click(screen.getByRole("button", { name: /quitar desde/i }));
    expect(screen.getByRole("button", { name: "Desde" })).toHaveTextContent("15/03/2026");
  });
});

describe("Toggle", () => {
  it("exposes switch semantics and toggles with Space", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Toggle label="Servicio activo" checked={false} onChange={onChange} />);
    const toggle = screen.getByRole("switch", { name: "Servicio activo" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    toggle.focus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("ConfirmDialog", () => {
  it("is an alertdialog, traps focus, closes with Escape and restores focus", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Borrar</button>
          <ConfirmDialog
            open={open}
            title="¿Borrar este servicio?"
            description="No se puede deshacer."
            confirmLabel="Sí, borrar"
            onConfirm={() => {}}
            onCancel={() => {
              onCancel();
              setOpen(false);
            }}
          />
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Borrar" });
    await user.click(trigger);

    const dialog = screen.getByRole("alertdialog", { name: "¿Borrar este servicio?" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    const confirm = screen.getByRole("button", { name: "Sí, borrar" });
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });

  it("renders nothing while closed", () => {
    render(
      <ConfirmDialog
        open={false}
        title="x"
        description="y"
        confirmLabel="z"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
