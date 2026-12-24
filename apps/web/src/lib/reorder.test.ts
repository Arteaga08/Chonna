import { describe, expect, it } from "vitest";
import { describeMove, moveItem } from "./reorder";

describe("moveItem", () => {
  it("moves an item up and down, returning a new array", () => {
    const list = ["a", "b", "c", "d"];
    expect(moveItem(list, 2, 1)).toEqual(["a", "c", "b", "d"]);
    expect(moveItem(list, 0, 3)).toEqual(["b", "c", "d", "a"]);
    expect(list).toEqual(["a", "b", "c", "d"]);
  });

  it("returns the same order for a no-op or out-of-range move", () => {
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], -1, 0)).toEqual(["a", "b"]);
  });
});

describe("describeMove", () => {
  it("announces the new position in Spanish", () => {
    expect(describeMove("Branding", 2, 5)).toBe("Branding movido a la posición 3 de 5");
  });
});
