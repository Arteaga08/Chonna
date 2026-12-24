import { vi } from "vitest";
import { Media } from "../../src/models/media.model.js";
import type { MediaProvider, ProviderAsset } from "../../src/services/media-provider.js";

let counter = 0;

/** Registers an image (or video) in the Media registry as if it had been uploaded. */
async function createMedia(resourceType: "image" | "video" = "image") {
  counter += 1;
  return Media.create({
    publicId: `chonna/test/projects/${resourceType}-${counter}-${Date.now()}`,
    resourceType,
    url: `https://res.cloudinary.com/demo/${resourceType}/upload/x${counter}.webp`,
    width: 1200,
    height: 800,
    format: resourceType === "image" ? "webp" : "mp4",
    bytes: 50_000,
    duration: resourceType === "video" ? 30 : null,
  });
}

/** In-memory provider: records calls, never touches the network. */
function createFakeProvider(overrides: Partial<MediaProvider> = {}) {
  const provider = {
    uploadImage: vi.fn(
      async (input: { buffer: Buffer; folder: string }): Promise<ProviderAsset> => ({
        publicId: `chonna/test/${input.folder}/img-${Date.now()}-${Math.random()}`,
        resourceType: "image",
        url: "https://res.cloudinary.com/demo/image/upload/fake.webp",
        width: 800,
        height: 600,
        format: "webp",
        bytes: input.buffer.length,
        duration: null,
      }),
    ),
    destroy: vi.fn(async () => undefined),
    signVideoUpload: vi.fn(() => ({
      uploadUrl: "https://api.cloudinary.com/v1_1/demo/video/upload",
      cloudName: "demo",
      apiKey: "key",
      timestamp: 1_700_000_000,
      signature: "sig",
    })),
    getVideoResource: vi.fn(async (): Promise<ProviderAsset | null> => null),
    ...overrides,
  };
  return provider;
}

export { createMedia, createFakeProvider };
