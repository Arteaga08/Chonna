import { describe, expect, it } from "vitest";
import { parseLeadFilters } from "./filters";

describe("parseLeadFilters", () => {
  it("keeps valid values", () => {
    expect(
      parseLeadFilters({
        status: "new",
        service: "64b0c0ffee0123456789abcd",
        from: "2026-12-01",
        to: "2026-12-31",
        search: " ana ",
        sort: "createdAt",
        page: "2",
      }),
    ).toEqual({
      status: "new",
      service: "64b0c0ffee0123456789abcd",
      from: "2026-12-01",
      to: "2026-12-31",
      search: "ana",
      sort: "createdAt",
      page: 2,
    });
  });

  it("drops anything the API would reject, so a hand-edited URL never breaks the page", () => {
    expect(
      parseLeadFilters({
        status: "hacked",
        service: "nope",
        from: "01/12/2026",
        to: "2026-13-40",
        sort: "name",
        page: "-4",
      }),
    ).toEqual({
      status: undefined,
      service: undefined,
      from: undefined,
      to: undefined,
      search: undefined,
      sort: undefined,
      page: 1,
    });
  });

  it("caps the search length like the API does", () => {
    expect(parseLeadFilters({ search: "x".repeat(300) }).search).toHaveLength(100);
  });
});
