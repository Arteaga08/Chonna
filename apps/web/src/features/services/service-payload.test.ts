import { describe, expect, it } from "vitest";
import { buildServicePayload } from "./service-payload";

const values = {
  name: " Branding ",
  tagline: " Marca con carácter ",
  description: " Identidad completa ",
  isActive: true,
};

describe("buildServicePayload", () => {
  it("trims text and keeps isActive", () => {
    expect(buildServicePayload(values, { kind: "unchanged" })).toEqual({
      name: "Branding",
      tagline: "Marca con carácter",
      description: "Identidad completa",
      isActive: true,
    });
  });

  it("leaves coverImage out when the image did not change", () => {
    expect("coverImage" in buildServicePayload(values, { kind: "unchanged" })).toBe(false);
  });

  it("sends null to remove the cover and mediaId+alt for a new one", () => {
    expect(buildServicePayload(values, { kind: "removed" }).coverImage).toBeNull();
    expect(
      buildServicePayload(values, {
        kind: "new",
        mediaId: "m1",
        alt: " Logo ",
        previewUrl: "u",
        resourceType: "image",
      }).coverImage,
    ).toEqual({ mediaId: "m1", alt: "Logo" });
  });
});
