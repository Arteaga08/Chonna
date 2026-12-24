import { describe, expect, it } from "vitest";
import { coverAlt, galleryImageAlt, logoAlt, serviceCoverAlt } from "./media-alt";

describe("media alt fallbacks", () => {
  it("keeps the alt the person wrote (decoded, trimmed)", () => {
    expect(coverAlt("  Mesa &lt;lista&gt;  ", "Campaña de verano")).toBe("Mesa <lista>");
    expect(logoAlt("Logo oficial", "Tacos Don Pepe")).toBe("Logo oficial");
  });

  it("derives a cover alt from the project title", () => {
    expect(coverAlt("", "Campaña de verano")).toBe("Portada de Campaña de verano");
    expect(coverAlt(null, "Campaña de verano")).toBe("Portada de Campaña de verano");
    expect(coverAlt("   ", "")).toBe("Portada del proyecto");
  });

  it("derives a logo alt from the client name", () => {
    expect(logoAlt("", "Tacos Don Pepe")).toBe("Logo de Tacos Don Pepe");
    expect(logoAlt(undefined, "")).toBe("Logo del cliente");
  });

  it("derives a gallery alt from the title and the 1-based position", () => {
    expect(galleryImageAlt("", "Campaña de verano", 0)).toBe("Campaña de verano, imagen 1");
    expect(galleryImageAlt("", "Campaña de verano", 2)).toBe("Campaña de verano, imagen 3");
    expect(galleryImageAlt("", "", 1)).toBe("Imagen 2 del proyecto");
    expect(galleryImageAlt("Plato", "Campaña", 1)).toBe("Plato");
  });

  it("derives a service cover alt from its name", () => {
    expect(serviceCoverAlt("", "Producción de video")).toBe("Producción de video");
    expect(serviceCoverAlt("", "")).toBe("Portada del servicio");
    expect(serviceCoverAlt("Set de grabación", "Producción de video")).toBe("Set de grabación");
  });
});
