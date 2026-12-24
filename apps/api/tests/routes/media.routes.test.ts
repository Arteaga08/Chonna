import sharp from "sharp";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Media } from "../../src/models/media.model.js";
import { Service } from "../../src/models/service.model.js";
import { __setMediaProviderForTests } from "../../src/services/media-provider.js";
import { VIDEO_FOLDER } from "../../src/services/video.service.js";
import { loginAdmin } from "../helpers/admin-session.js";
import { createFakeProvider, createMedia } from "../helpers/media.js";
import { serveAppForFile } from "../helpers/serve-app.js";

const MEDIA = "/api/v1/admin/media";
let url: string;
let provider: ReturnType<typeof createFakeProvider>;

beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

beforeEach(() => {
  provider = createFakeProvider();
  __setMediaProviderForTests(provider);
});

afterEach(() => __setMediaProviderForTests("unset"));

async function pngBuffer(width = 3000, height = 1500): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#0B369A" } })
    .png()
    .toBuffer();
}

describe("POST /admin/media/images", () => {
  it("requires an authenticated admin", async () => {
    const response = await request(url)
      .post(`${MEDIA}/images`)
      .field("folder", "projects")
      .attach("file", await pngBuffer(10, 10), "a.png");
    expect(response.status).toBe(401);
    expect(provider.uploadImage).not.toHaveBeenCalled();
  });

  it("resizes to 2400 px, converts to WEBP, registers the media and audits it", async () => {
    const { agent } = await loginAdmin(url);
    const response = await agent
      .post(`${MEDIA}/images`)
      .field("folder", "projects")
      .attach("file", await pngBuffer(), {
        filename: "../../etc/passwd.png",
        contentType: "image/png",
      })
      .expect(201);

    expect(provider.uploadImage).toHaveBeenCalledOnce();
    const sent = provider.uploadImage.mock.calls[0]![0];
    expect(sent.folder).toBe("projects");
    const meta = await sharp(sent.buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(2400);
    expect(meta.exif).toBeUndefined();

    expect(response.body.data).toMatchObject({ resourceType: "image", format: "webp" });
    expect(await Media.countDocuments()).toBe(1);
    expect(await AuditLog.countDocuments({ action: "MEDIA_UPLOADED", module: "media" })).toBe(1);
  });

  it("judges the file by its bytes, not by its name or declared type", async () => {
    const { agent } = await loginAdmin(url);
    const svg = Buffer.from(
      "<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
    );
    const response = await agent
      .post(`${MEDIA}/images`)
      .field("folder", "projects")
      .attach("file", svg, { filename: "foto.png", contentType: "image/png" })
      .expect(400);
    expect(response.body.code).toBe("MEDIA_INVALID_FILE");
    expect(response.body.message).toMatch(/JPG, PNG o WEBP/);
    expect(provider.uploadImage).not.toHaveBeenCalled();
  });

  it("refuses a corrupt image that only has valid magic bytes", async () => {
    const { agent } = await loginAdmin(url);
    const corrupt = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64),
    ]);
    await agent
      .post(`${MEDIA}/images`)
      .field("folder", "projects")
      .attach("file", corrupt, "x.png")
      .expect(400);
    expect(provider.uploadImage).not.toHaveBeenCalled();
  });

  it("answers 413 above 10 MB, before reaching the provider", async () => {
    const { agent } = await loginAdmin(url);
    const big = Buffer.concat([await pngBuffer(10, 10), Buffer.alloc(10 * 1024 * 1024 + 1)]);
    const response = await agent
      .post(`${MEDIA}/images`)
      .field("folder", "projects")
      .attach("file", big, "big.png");
    expect(response.status).toBe(413);
    expect(response.body.code).toBe("MEDIA_TOO_LARGE");
    expect(provider.uploadImage).not.toHaveBeenCalled();
  });

  it("answers 400, not 500, to a truncated multipart body", async () => {
    const { agent } = await loginAdmin(url);
    const response = await agent
      .post(`${MEDIA}/images`)
      .set("Content-Type", "multipart/form-data; boundary=XYZ")
      .send('--XYZ\r\nContent-Disposition: form-data; name="folder"\r\n\r\nprojects');
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("MEDIA_INVALID_FILE");
  });

  it("validates the folder and requires a file", async () => {
    const { agent } = await loginAdmin(url);
    const badFolder = await agent
      .post(`${MEDIA}/images`)
      .field("folder", "../secret")
      .attach("file", await pngBuffer(10, 10), "a.png")
      .expect(400);
    expect(badFolder.body.errors).toHaveProperty("folder");

    const noFile = await agent.post(`${MEDIA}/images`).field("folder", "projects").expect(400);
    expect(noFile.body.code).toBe("MEDIA_INVALID_FILE");
  });

  it("answers 503 when the provider is not configured, never a fake success", async () => {
    __setMediaProviderForTests(undefined);
    const { agent } = await loginAdmin(url);
    const response = await agent
      .post(`${MEDIA}/images`)
      .field("folder", "services")
      .attach("file", await pngBuffer(10, 10), "a.png")
      .expect(503);
    expect(response.body.code).toBe("MEDIA_NOT_CONFIGURED");
    expect(await Media.countDocuments()).toBe(0);
  });

  it("cleans up at the provider when the registry write fails", async () => {
    const { agent } = await loginAdmin(url);
    const spy = vi.spyOn(Media, "create").mockRejectedValueOnce(new Error("db down"));
    await agent
      .post(`${MEDIA}/images`)
      .field("folder", "projects")
      .attach("file", await pngBuffer(10, 10), "a.png")
      .expect(500);
    const uploaded = await provider.uploadImage.mock.results[0]!.value;
    expect(provider.destroy).toHaveBeenCalledWith(uploaded.publicId, "image");
    spy.mockRestore();
  });
});

describe("video endpoints", () => {
  it("issues a signature and registers a verified video", async () => {
    const { agent } = await loginAdmin(url);
    const signature = await agent.post(`${MEDIA}/video-signature`).expect(200);
    const publicId = signature.body.data.publicId as string;
    expect(publicId.startsWith(`${VIDEO_FOLDER}/`)).toBe(true);
    expect(signature.headers["cache-control"]).toBe("no-store");

    provider.getVideoResource.mockResolvedValueOnce({
      publicId,
      resourceType: "video",
      url: "https://res.cloudinary.com/demo/video/upload/x.mp4",
      width: 1080,
      height: 1920,
      format: "mp4",
      bytes: 1000,
      duration: 10,
    });
    const registered = await agent.post(`${MEDIA}/videos`).send({ publicId }).expect(201);
    expect(registered.body.data).toMatchObject({ publicId, resourceType: "video" });
  });

  it("validates the body of the registration", async () => {
    const { agent } = await loginAdmin(url);
    const response = await agent
      .post(`${MEDIA}/videos`)
      .send({ publicId: { $gt: "" } })
      .expect(400);
    expect(response.body.code).toBe("VALIDATION_FAILED");
  });
});

describe("DELETE /admin/media/:id", () => {
  it("refuses while a service uses it and deletes it otherwise", async () => {
    const { agent } = await loginAdmin(url);
    const used = await createMedia();
    const free = await createMedia();
    await Service.create({
      name: "Branding",
      slug: "branding",
      coverImage: {
        publicId: used.publicId,
        resourceType: "image",
        url: used.url,
        width: 1,
        height: 1,
        format: "webp",
        bytes: 1,
        alt: "x",
      },
    });

    expect((await agent.delete(`${MEDIA}/${used.id}`).expect(409)).body.code).toBe("MEDIA_IN_USE");
    await agent.delete(`${MEDIA}/${free.id}`).expect(200);
    expect(provider.destroy).toHaveBeenCalledWith(free.publicId, "image");
    expect(await Media.exists({ _id: free.id })).toBeNull();
    expect(await AuditLog.countDocuments({ action: "MEDIA_DELETED" })).toBe(1);
    await agent.delete(`${MEDIA}/${free.id}`).expect(404);
  });
});
