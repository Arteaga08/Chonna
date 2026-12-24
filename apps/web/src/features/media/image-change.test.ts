import { describe, expect, it } from "vitest";
import { imageChangeToPayload, type ImageChange } from "./image-change";

describe("imageChangeToPayload", () => {
  it("omits the field when the image did not change (partial update)", () => {
    expect(imageChangeToPayload({ kind: "unchanged" })).toBeUndefined();
  });

  it("sends null to remove it", () => {
    expect(imageChangeToPayload({ kind: "removed" })).toBeNull();
  });

  it("sends mediaId and alt for a new image", () => {
    const change: ImageChange = {
      kind: "new",
      mediaId: "64b0c0ffee0123456789abcd",
      alt: " Fachada de la taquería ",
      previewUrl: "https://x/y.webp",
      resourceType: "image",
    };
    expect(imageChangeToPayload(change)).toEqual({
      mediaId: "64b0c0ffee0123456789abcd",
      alt: "Fachada de la taquería",
    });
  });
});
