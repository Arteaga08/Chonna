import { describe, expect, it } from "vitest";
import {
  addDays,
  buildMonthGrid,
  formatDisplayDate,
  formatIsoDate,
  parseIsoDate,
} from "./date-utils";

describe("date-utils", () => {
  it("parses and formats YYYY-MM-DD without timezone drift", () => {
    const date = parseIsoDate("2026-12-23");
    expect(date).not.toBeNull();
    expect(formatIsoDate(date!)).toBe("2026-12-23");
  });

  it("rejects invalid dates", () => {
    for (const value of ["", "2026-13-01", "2026-02-30", "23/12/2026", "2026-1-1"]) {
      expect(parseIsoDate(value), value).toBeNull();
    }
  });

  it("formats for display in Spanish (dd/mm/yyyy)", () => {
    expect(formatDisplayDate("2026-03-05")).toBe("05/03/2026");
    expect(formatDisplayDate("")).toBe("");
  });

  it("adds days across month and year boundaries", () => {
    expect(formatIsoDate(addDays(parseIsoDate("2026-12-31")!, 1))).toBe("2027-01-01");
    expect(formatIsoDate(addDays(parseIsoDate("2026-03-01")!, -1))).toBe("2026-02-28");
  });

  it("builds a Monday-first month grid padded with the neighbours", () => {
    const grid = buildMonthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(grid.length % 7).toBe(0);
    expect(grid[0]).toMatchObject({ iso: "2026-11-30", inMonth: false });
    expect(grid[1]).toMatchObject({ iso: "2026-12-01", inMonth: true });
    expect(grid.filter((cell) => cell.inMonth)).toHaveLength(31);
  });
});
