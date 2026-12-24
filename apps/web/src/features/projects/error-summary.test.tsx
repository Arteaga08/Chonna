// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SilentFieldErrors, TextInput } from "@/components/ui/field";
import { ErrorSummary } from "./error-summary";

const errors = { title: "Agrega un título", summary: "Escribe un resumen" };

describe("ErrorSummary", () => {
  it("takes focus when it appears and again when the same errors come back", () => {
    const first = {};
    const { rerender } = render(<ErrorSummary errors={errors} title="Revisa" focusKey={first} />);
    const summary = screen.getByRole("alert");
    expect(summary).toHaveFocus();
    summary.blur();
    rerender(<ErrorSummary errors={errors} title="Revisa" focusKey={first} />);
    expect(summary).not.toHaveFocus();
    rerender(<ErrorSummary errors={errors} title="Revisa" focusKey={{}} />);
    expect(summary).toHaveFocus();
  });

  it("moves focus to the section its link points at", async () => {
    render(
      <>
        <ErrorSummary errors={errors} title="Revisa" focusKey={{}} />
        <section id="datos" aria-label="Datos" />
        <section id="caso" aria-label="Caso" />
      </>,
    );
    await userEvent.setup().click(screen.getByRole("link", { name: "Caso" }));
    expect(screen.getByRole("region", { name: "Caso" })).toHaveFocus();
  });
});

describe("SilentFieldErrors", () => {
  it("keeps field errors out of the live region (the summary announces them)", () => {
    const { rerender } = render(<TextInput label="Título" error="Agrega un título" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Agrega un título");
    rerender(
      <SilentFieldErrors>
        <TextInput label="Título" error="Agrega un título" />
      </SilentFieldErrors>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveAccessibleDescription("Agrega un título");
  });
});
