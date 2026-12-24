import { describe, expect, it } from "vitest";
import { buildQuery, firstParam } from "./query-string";

describe("buildQuery", () => {
  it("skips empty, null and undefined values", () => {
    expect(buildQuery({ status: "new", search: "", service: undefined, page: null })).toBe(
      "?status=new",
    );
  });

  it("returns an empty string when nothing is set", () => {
    expect(buildQuery({ search: "" })).toBe("");
  });

  it("drops page 1 (the default) so links stay clean", () => {
    expect(buildQuery({ status: "new", page: 1 })).toBe("?status=new");
    expect(buildQuery({ status: "new", page: 3 })).toBe("?status=new&page=3");
  });

  it("encodes values", () => {
    expect(buildQuery({ search: "ana lópez & co" })).toBe("?search=ana+l%C3%B3pez+%26+co");
  });
});

describe("firstParam", () => {
  it("takes the first of repeated params and trims", () => {
    expect(firstParam(["a", "b"])).toBe("a");
    expect(firstParam("  x ")).toBe("x");
    expect(firstParam(undefined)).toBeUndefined();
    expect(firstParam("")).toBeUndefined();
  });
});
