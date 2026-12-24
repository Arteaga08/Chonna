// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it } from "vitest";
import { useFocusAfterRemove } from "./use-focus-after-remove";

function List({ initial }: { initial: string[] }) {
  const [rows, setRows] = useState(initial);
  const containerRef = useRef<HTMLDivElement>(null);
  const markRemoved = useFocusAfterRemove(containerRef, "[data-remove]", "[data-add]", rows.length);
  return (
    <div ref={containerRef}>
      {rows.map((row, index) => (
        <button
          key={row}
          type="button"
          data-remove
          onClick={() => {
            markRemoved(index);
            setRows(rows.filter((_, position) => position !== index));
          }}
        >
          Quitar {row}
        </button>
      ))}
      <button type="button" data-add>
        Agregar
      </button>
    </div>
  );
}

describe("useFocusAfterRemove", () => {
  it("moves focus to the next remove button", async () => {
    render(<List initial={["a", "b", "c"]} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Quitar b" }));
    expect(screen.getByRole("button", { name: "Quitar c" })).toHaveFocus();
  });

  it("falls back to the add button when the last row goes", async () => {
    render(<List initial={["a", "b"]} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Quitar b" }));
    expect(screen.getByRole("button", { name: "Agregar" })).toHaveFocus();
  });
});
