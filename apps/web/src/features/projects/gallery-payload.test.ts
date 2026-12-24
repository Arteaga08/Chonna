import type { MediaItem } from "@chonna/shared";
import { describe, expect, it } from "vitest";
import {
  buildGalleryItemPayload,
  describeGalleryItem,
  hasOrderChanged,
  validateGalleryDraft,
  type GalleryDraft,
} from "./gallery-payload";

const image: GalleryDraft = {
  kind: "image",
  mediaId: "a".repeat(24),
  previewUrl: "https://res.cloudinary.com/x.webp",
  alt: "  Mesa con tacos  ",
};
const link: GalleryDraft = {
  kind: "link",
  url: " https://youtu.be/abc ",
  label: " Video completo ",
};

describe("buildGalleryItemPayload", () => {
  it("sends media as { type, mediaId, alt } with trimmed alt", () => {
    expect(buildGalleryItemPayload(image)).toEqual({
      type: "image",
      mediaId: "a".repeat(24),
      alt: "Mesa con tacos",
    });
  });
  it("sends a link as { type, url, label }", () => {
    expect(buildGalleryItemPayload(link)).toEqual({
      type: "link",
      url: "https://youtu.be/abc",
      label: "Video completo",
    });
  });
});

describe("validateGalleryDraft", () => {
  it("requires the alt text of an image", () => {
    expect(validateGalleryDraft({ ...image, alt: " " })).toEqual({
      alt: "Describe la imagen para quien no puede verla",
    });
  });
  it("lets a video go without a description", () => {
    expect(validateGalleryDraft({ ...image, kind: "video", alt: "" })).toEqual({});
  });
  it("requires an https link", () => {
    expect(
      validateGalleryDraft({ kind: "link", url: "http://sitio.com", label: "" }).url,
    ).toBeDefined();
    expect(
      validateGalleryDraft({ kind: "link", url: "no es un enlace", label: "" }).url,
    ).toBeDefined();
    expect(validateGalleryDraft({ kind: "link", url: "", label: "" }).url).toBeDefined();
    expect(validateGalleryDraft(link)).toEqual({});
  });
});

describe("describeGalleryItem", () => {
  const asset = { alt: "Fachada &lt;nueva&gt;" } as MediaItem["asset"];
  it("uses the alt, the label or a numbered fallback", () => {
    expect(describeGalleryItem({ id: "1", type: "image", asset, url: null, label: null }, 0)).toBe(
      "Fachada <nueva>",
    );
    expect(
      describeGalleryItem(
        {
          id: "2",
          type: "video",
          asset: { alt: "" } as MediaItem["asset"],
          url: null,
          label: null,
        },
        1,
      ),
    ).toBe("Video 2");
    expect(
      describeGalleryItem(
        { id: "3", type: "link", asset: null, url: "https://a.com", label: "Reel" },
        2,
      ),
    ).toBe("Reel");
    expect(
      describeGalleryItem(
        { id: "4", type: "link", asset: null, url: "https://a.com", label: null },
        3,
      ),
    ).toBe("https://a.com");
  });
});

describe("hasOrderChanged", () => {
  it("compares ids in order", () => {
    expect(hasOrderChanged(["1", "2"], ["1", "2"])).toBe(false);
    expect(hasOrderChanged(["1", "2"], ["2", "1"])).toBe(true);
  });
});
