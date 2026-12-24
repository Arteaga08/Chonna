import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps panel paths with query", () => {
    expect(safeNextPath("/admin/leads?page=2")).toBe("/admin/leads?page=2");
    expect(safeNextPath("/admin")).toBe("/admin");
  });

  it("falls back to /admin for anything else", () => {
    for (const value of [
      null,
      undefined,
      "",
      "/",
      "/other",
      "//evil.example",
      "https://evil.example",
      "/admin/../x",
      "/adminx",
      "\\admin",
      "/admin\\evil",
      "/admin/login",
    ]) {
      expect(safeNextPath(value), String(value)).toBe("/admin");
    }
  });

  it("rejects control characters", () => {
    expect(safeNextPath("/admin/leads\n")).toBe("/admin");
  });
});
