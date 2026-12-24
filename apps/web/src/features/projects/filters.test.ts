import { describe, expect, it } from "vitest";
import { parseProjectFilters } from "./filters";

describe("parseProjectFilters", () => {
  it("keeps valid values", () => {
    expect(
      parseProjectFilters({
        status: "published",
        service: "64b0c0ffee0123456789abcd",
        featured: "true",
        search: " taquería ",
        page: "3",
      }),
    ).toEqual({
      status: "published",
      service: "64b0c0ffee0123456789abcd",
      featured: true,
      search: "taquería",
      page: 3,
    });
  });

  it("drops invalid values so a hand-edited URL never breaks the page", () => {
    expect(
      parseProjectFilters({ status: "deleted", service: "x", featured: "maybe", page: "0" }),
    ).toEqual({
      status: undefined,
      service: undefined,
      featured: undefined,
      search: undefined,
      page: 1,
    });
  });

  it("treats only the string 'true' as featured", () => {
    expect(parseProjectFilters({ featured: "false" }).featured).toBeUndefined();
  });
});
