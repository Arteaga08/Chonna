import { beforeEach, describe, expect, it, vi } from "vitest";

/** Hand-rolled fake: a vi.fn() spy reports rejected promises as unhandled, even when caught. */
type AdminCall = [publicId: string, options: Record<string, unknown>];
let calls: AdminCall[] = [];
let behavior: () => Promise<unknown> = async () => undefined;

vi.mock("../../src/config/cloudinary.js", () => ({
  getCloudinary: () => ({
    api: {
      resource: (publicId: string, options: Record<string, unknown>) => {
        calls.push([publicId, options]);
        return behavior();
      },
    },
  }),
  isCloudinaryConfigured: () => true,
}));

const { createCloudinaryProvider } = await import("../../src/services/cloudinary-provider.js");

const PUBLIC_ID = "chonna/test/projects/videos/3f1c2a4e-9b7d-4c1a-8e2f-0a1b2c3d4e5f";

function adminResource(overrides: Record<string, unknown> = {}) {
  return {
    public_id: PUBLIC_ID,
    resource_type: "video",
    secure_url: "https://res.cloudinary.com/demo/video/upload/v1/x.mp4",
    width: 640,
    height: 360,
    format: "mp4",
    bytes: 22299,
    duration: 3,
    ...overrides,
  };
}

function providerError(httpCode: number): Error {
  return Object.assign(new Error("Provider error"), { http_code: httpCode });
}

beforeEach(() => {
  calls = [];
  behavior = async () => undefined;
});

describe("cloudinary provider · getVideoResource", () => {
  it("asks for media metadata, the only way the Admin API returns duration for videos", async () => {
    behavior = async () => adminResource();

    await createCloudinaryProvider().getVideoResource(PUBLIC_ID);

    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(PUBLIC_ID);
    expect(calls[0][1]).toMatchObject({ resource_type: "video", media_metadata: true });
  });

  it("maps the duration reported by the provider", async () => {
    behavior = async () => adminResource({ duration: 42.5 });

    const asset = await createCloudinaryProvider().getVideoResource(PUBLIC_ID);

    expect(asset).toMatchObject({ publicId: PUBLIC_ID, resourceType: "video", duration: 42.5 });
  });

  it("returns null when the provider answers 404", async () => {
    behavior = async () => {
      throw providerError(404);
    };

    await expect(createCloudinaryProvider().getVideoResource(PUBLIC_ID)).resolves.toBeNull();
  });

  it("fails closed with 502 on any other provider error", async () => {
    behavior = async () => {
      throw providerError(500);
    };

    await expect(createCloudinaryProvider().getVideoResource(PUBLIC_ID)).rejects.toMatchObject({
      statusCode: 502,
    });
  });
});
