import { describe, expect, it } from "vitest";
import { buildCrumbs } from "./nav-items";

describe("buildCrumbs", () => {
  it("labels known segments in Spanish and links each level", () => {
    expect(buildCrumbs("/admin/projects")).toEqual([
      { label: "Proyectos", href: "/admin/projects" },
    ]);
    expect(buildCrumbs("/admin/services/new")).toEqual([
      { label: "Servicios", href: "/admin/services" },
      { label: "Nuevo", href: "/admin/services/new" },
    ]);
  });

  it("shows ids as 'Detalle'", () => {
    expect(buildCrumbs("/admin/leads/64b0c0ffee0123456789abcd")[1]).toEqual({
      label: "Detalle",
      href: "/admin/leads/64b0c0ffee0123456789abcd",
    });
  });

  it("returns nothing for the panel root", () => {
    expect(buildCrumbs("/admin")).toEqual([]);
  });
});
