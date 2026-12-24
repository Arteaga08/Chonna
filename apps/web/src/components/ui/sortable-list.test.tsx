// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SortableList } from "./sortable-list";

interface Item {
  id: string;
  name: string;
}
const ITEMS: Item[] = [
  { id: "1", name: "Marketing" },
  { id: "2", name: "Branding" },
  { id: "3", name: "Web" },
];

function Harness() {
  const [items, setItems] = useState(ITEMS);
  return (
    <SortableList
      items={items}
      getId={(i) => i.id}
      getLabel={(i) => i.name}
      onReorder={setItems}
      renderItem={(i) => <span>{i.name}</span>}
    />
  );
}

const order = () =>
  screen.getAllByRole("listitem").map((li) => li.textContent?.replace(/\s/g, "") ?? "");

describe("SortableList", () => {
  it("moves items with the up/down buttons and announces the new position", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Subir Branding" }));
    expect(order()[0]).toContain("Branding");
    expect(screen.getByText("Branding movido a la posición 1 de 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Bajar Branding" }));
    expect(order()[1]).toContain("Branding");
  });

  it("disables up on the first row and down on the last", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Subir Marketing" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar Web" })).toBeDisabled();
  });

  it("gives every row a keyboard-reachable drag handle", () => {
    render(<Harness />);
    expect(screen.getAllByRole("button", { name: /^Arrastrar / })).toHaveLength(3);
  });
});
