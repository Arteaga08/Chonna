import { describe, expect, it } from "vitest";
import { buildMeta, escapeRegex, parseListQuery } from "../../src/utils/parse-list-query.js";

describe("parseListQuery", () => {
  it("applies defaults", () => {
    expect(parseListQuery({})).toEqual({
      page: 1,
      limit: 20,
      sort: { field: "createdAt", direction: "asc" },
      search: undefined,
    });
  });

  it("parses page, limit (capped at 100), descending sort and trimmed search", () => {
    const query = parseListQuery({ page: "3", limit: "500", sort: "-title", search: "  hola " });
    expect(query).toMatchObject({
      page: 3,
      limit: 100,
      sort: { field: "title", direction: "desc" },
      search: "hola",
    });
  });

  it("falls back on garbage numbers", () => {
    expect(parseListQuery({ page: "-2", limit: "abc" })).toMatchObject({ page: 1, limit: 20 });
  });
});

describe("buildMeta / escapeRegex", () => {
  it("computes pages with a minimum of 1", () => {
    expect(buildMeta(0, { page: 1, limit: 20 }).pages).toBe(1);
    expect(buildMeta(41, { page: 1, limit: 20 })).toEqual({
      total: 41,
      page: 1,
      limit: 20,
      pages: 3,
    });
  });

  it("escapes regex metacharacters", () => {
    expect(escapeRegex("a.b*c(d)")).toBe("a\\.b\\*c\\(d\\)");
  });
});
