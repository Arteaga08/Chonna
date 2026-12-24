import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "../../src/utils/slugify.js";

describe("slugify", () => {
  it("lowercases, strips accents and punctuation and joins with dashes", () => {
    expect(slugify("  Campañas UGC & Más!  ")).toBe("campanas-ugc-mas");
    expect(slugify("Diseño — Web/Apps 2026")).toBe("diseno-web-apps-2026");
  });

  it("falls back when nothing usable is left and caps the length", () => {
    expect(slugify("¡¿!?")).toBe("sin-titulo");
    expect(slugify("a".repeat(300)).length).toBeLessThanOrEqual(100);
  });
});

describe("uniqueSlug", () => {
  it("appends -2, -3… while the candidate is taken", async () => {
    const taken = new Set(["branding", "branding-2"]);
    await expect(uniqueSlug("Branding", async (s) => taken.has(s))).resolves.toBe("branding-3");
    await expect(uniqueSlug("Nuevo", async () => false)).resolves.toBe("nuevo");
  });
});
