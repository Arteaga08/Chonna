import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Media } from "../../src/models/media.model.js";
import {
  __setMediaProviderForTests,
  type ProviderAsset,
} from "../../src/services/media-provider.js";
import {
  VIDEO_FOLDER,
  createVideoSignature,
  registerVideo,
} from "../../src/services/video.service.js";
import { createFakeProvider } from "../helpers/media.js";

const actor = { actorId: new Types.ObjectId().toString(), ip: "203.0.113.1", userAgent: "test" };
const VALID_ID = `${VIDEO_FOLDER}/3f1c2a4e-9b7d-4c1a-8e2f-0a1b2c3d4e5f`;

let provider: ReturnType<typeof createFakeProvider>;

function videoResource(overrides: Partial<ProviderAsset> = {}): ProviderAsset {
  return {
    publicId: VALID_ID,
    resourceType: "video",
    url: "https://res.cloudinary.com/demo/video/upload/v1/x.mp4",
    width: 1080,
    height: 1920,
    format: "mp4",
    bytes: 20 * 1024 * 1024,
    duration: 45.2,
    ...overrides,
  };
}

beforeEach(() => {
  provider = createFakeProvider();
  __setMediaProviderForTests(provider);
});

afterEach(() => __setMediaProviderForTests("unset"));

describe("createVideoSignature", () => {
  it("signs a server-generated public id inside the videos folder with the allowed formats", () => {
    const signature = createVideoSignature();
    expect(signature.publicId).toMatch(
      new RegExp(`^${VIDEO_FOLDER}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`),
    );
    expect(provider.signVideoUpload).toHaveBeenCalledWith({
      publicId: signature.publicId,
      allowedFormats: "mp4,mov,webm",
    });
    expect(signature).toMatchObject({
      overwrite: false,
      allowedFormats: "mp4,mov,webm",
      maxBytes: 100 * 1024 * 1024,
      maxDurationSeconds: 180,
      signature: "sig",
    });
    expect(createVideoSignature().publicId).not.toBe(signature.publicId);
  });

  it("answers 503 when the provider is not configured", () => {
    __setMediaProviderForTests(undefined);
    expect(() => createVideoSignature()).toThrow(expect.objectContaining({ statusCode: 503 }));
  });
});

describe("registerVideo", () => {
  it("registers a video only after verifying it against the provider", async () => {
    provider.getVideoResource.mockResolvedValueOnce(videoResource());
    const record = await registerVideo(VALID_ID, actor);

    expect(provider.getVideoResource).toHaveBeenCalledWith(VALID_ID);
    expect(record).toMatchObject({ publicId: VALID_ID, resourceType: "video", duration: 45.2 });
    expect(await Media.countDocuments({ publicId: VALID_ID })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "MEDIA_UPLOADED", module: "media" })).toBe(1);
  });

  it("refuses a public id outside the expected folder without asking the provider", async () => {
    for (const bad of [
      "chonna/other/projects/videos/3f1c2a4e-9b7d-4c1a-8e2f-0a1b2c3d4e5f",
      `${VIDEO_FOLDER}/../evil`,
      `${VIDEO_FOLDER}/not-a-uuid`,
      `${VIDEO_FOLDER}/3f1c2a4e-9b7d-4c1a-8e2f-0a1b2c3d4e5f/extra`,
    ]) {
      await expect(registerVideo(bad, actor)).rejects.toMatchObject({
        statusCode: 422,
        code: "MEDIA_VERIFICATION_FAILED",
      });
    }
    expect(provider.getVideoResource).not.toHaveBeenCalled();
    expect(provider.destroy).not.toHaveBeenCalled();
  });

  it("answers 422 when the video does not exist at the provider", async () => {
    provider.getVideoResource.mockResolvedValueOnce(null);
    await expect(registerVideo(VALID_ID, actor)).rejects.toMatchObject({ statusCode: 422 });
    expect(await Media.countDocuments()).toBe(0);
  });

  it.each([
    ["too heavy", { bytes: 100 * 1024 * 1024 + 1 }, /100 MB/],
    ["too long", { duration: 180.5 }, /3 minutos/],
    ["without duration", { duration: null }, /duración/],
    ["wrong format", { format: "avi" }, /MP4, MOV o WEBM/],
    ["not a video", { resourceType: "image" as const }, /video/],
    [
      "another public id",
      { publicId: `${VIDEO_FOLDER}/00000000-0000-4000-8000-000000000000` },
      /video/,
    ],
  ])(
    "rejects a video that is %s, deletes it at the provider and stores nothing",
    async (_name, overrides, message) => {
      provider.getVideoResource.mockResolvedValueOnce(videoResource(overrides));
      await expect(registerVideo(VALID_ID, actor)).rejects.toMatchObject({
        statusCode: 422,
        code: "MEDIA_VERIFICATION_FAILED",
        message: expect.stringMatching(message),
      });
      expect(provider.destroy).toHaveBeenCalledWith(VALID_ID, "video");
      expect(await Media.countDocuments()).toBe(0);
    },
  );

  it("refuses to register the same video twice", async () => {
    provider.getVideoResource.mockResolvedValue(videoResource());
    await registerVideo(VALID_ID, actor);
    await expect(registerVideo(VALID_ID, actor)).rejects.toMatchObject({
      statusCode: 409,
      code: "MEDIA_ALREADY_REGISTERED",
    });
    expect(provider.destroy).not.toHaveBeenCalled();
    expect(await Media.countDocuments()).toBe(1);
  });

  it("still rejects when the provider cleanup fails (best-effort delete)", async () => {
    provider.getVideoResource.mockResolvedValueOnce(videoResource({ bytes: 999 * 1024 * 1024 }));
    provider.destroy.mockRejectedValueOnce(new Error("provider down"));
    await expect(registerVideo(VALID_ID, actor)).rejects.toMatchObject({ statusCode: 422 });
  });
});
