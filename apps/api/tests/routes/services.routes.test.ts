import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Lead } from "../../src/models/lead.model.js";
import { Media } from "../../src/models/media.model.js";
import { Project } from "../../src/models/project.model.js";
import { Service } from "../../src/models/service.model.js";
import { __setMediaProviderForTests } from "../../src/services/media-provider.js";
import { __setRevalidationForTests } from "../../src/services/revalidation.service.js";
import { loginAdmin } from "../helpers/admin-session.js";
import { createFakeProvider, createMedia } from "../helpers/media.js";
import { serveAppForFile } from "../helpers/serve-app.js";

const ADMIN = "/api/v1/admin/services";
let url: string;
let provider: ReturnType<typeof createFakeProvider>;
let revalidateFetch: ReturnType<typeof vi.fn>;

beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

beforeEach(() => {
  provider = createFakeProvider();
  __setMediaProviderForTests(provider);
  revalidateFetch = vi.fn(async () => new Response("{}", { status: 200 }));
  __setRevalidationForTests({
    url: "http://web.test/r",
    secret: "s".repeat(48),
    fetch: revalidateFetch,
  });
});

afterEach(() => {
  __setMediaProviderForTests("unset");
  __setRevalidationForTests(undefined);
});

function revalidatedTags(): string[] {
  return revalidateFetch.mock.calls.flatMap(
    (call) => (JSON.parse((call[1] as RequestInit).body as string) as { tags: string[] }).tags,
  );
}

describe("admin services", () => {
  it("requires an authenticated admin", async () => {
    expect((await request(url).get(ADMIN)).status).toBe(401);
    expect((await request(url).post(ADMIN).send({ name: "X" })).status).toBe(401);
  });

  it("creates with a derived unique slug, the next order and a cover copied from the registry", async () => {
    const { agent } = await loginAdmin(url);
    const media = await createMedia();

    const first = await agent
      .post(ADMIN)
      .send({ name: "Campañas UGC", coverImage: { mediaId: media.id, alt: "Creadora grabando" } })
      .expect(201);
    expect(first.body.data).toMatchObject({
      name: "Campañas UGC",
      slug: "campanas-ugc",
      order: 0,
      isActive: true,
      coverImage: { publicId: media.publicId, url: media.url, alt: "Creadora grabando" },
    });

    const second = await agent.post(ADMIN).send({ name: "Campañas UGC" }).expect(201);
    expect(second.body.data).toMatchObject({ slug: "campanas-ugc-2", order: 1, coverImage: null });

    expect(await AuditLog.countDocuments({ action: "SERVICE_CREATED", module: "services" })).toBe(
      2,
    );
    await vi.waitFor(() => expect(revalidatedTags()).toEqual(expect.arrayContaining(["services"])));
  });

  it("accepts a cover without alt text (stored empty; the front derives a fallback)", async () => {
    const { agent } = await loginAdmin(url);
    const image = await createMedia();

    const noAlt = await agent
      .post(ADMIN)
      .send({ name: "Branding sin alt", coverImage: { mediaId: image.id } })
      .expect(201);
    expect(noAlt.body.data.coverImage.alt).toBe("");
  });

  it("refuses an unknown media id and a video as cover", async () => {
    const { agent } = await loginAdmin(url);
    const video = await createMedia("video");

    const unknown = await agent
      .post(ADMIN)
      .send({ name: "Branding", coverImage: { mediaId: "0".repeat(24), alt: "x" } })
      .expect(400);
    expect(unknown.body.errors).toHaveProperty("coverImage.mediaId");

    await agent
      .post(ADMIN)
      .send({ name: "Branding", coverImage: { mediaId: video.id, alt: "x" } })
      .expect(400);
  });

  it("ignores a client-sent slug, url or order (mass assignment)", async () => {
    const { agent } = await loginAdmin(url);
    const created = await agent
      .post(ADMIN)
      .send({ name: "Marketing", slug: "hack", order: 99, coverImage: null, url: "https://evil" })
      .expect(201);
    expect(created.body.data).toMatchObject({ slug: "marketing", order: 0 });
  });

  it("replaces the cover, keeps the slug and releases the old asset only when unused", async () => {
    const { agent } = await loginAdmin(url);
    const oldImage = await createMedia();
    const newImage = await createMedia();
    const created = await agent
      .post(ADMIN)
      .send({ name: "Branding", coverImage: { mediaId: oldImage.id, alt: "Logo" } })
      .expect(201);

    const updated = await agent
      .patch(`${ADMIN}/${created.body.data.id}`)
      .send({ name: "Branding y diseño", coverImage: { mediaId: newImage.id, alt: "Nuevo" } })
      .expect(200);
    expect(updated.body.data).toMatchObject({ name: "Branding y diseño", slug: "branding" });
    expect(updated.body.data.coverImage.publicId).toBe(newImage.publicId);

    await vi.waitFor(() =>
      expect(provider.destroy).toHaveBeenCalledWith(oldImage.publicId, "image"),
    );
    expect(await Media.exists({ publicId: oldImage.publicId })).toBeNull();
    expect(await Media.exists({ publicId: newImage.publicId })).not.toBeNull();
  });

  it("does not release an asset another service still uses", async () => {
    const { agent } = await loginAdmin(url);
    const shared = await createMedia();
    const a = await agent
      .post(ADMIN)
      .send({ name: "A servicio", coverImage: { mediaId: shared.id, alt: "x" } })
      .expect(201);
    await agent
      .post(ADMIN)
      .send({ name: "B servicio", coverImage: { mediaId: shared.id, alt: "x" } })
      .expect(201);

    await agent.patch(`${ADMIN}/${a.body.data.id}`).send({ coverImage: null }).expect(200);
    expect(provider.destroy).not.toHaveBeenCalled();
    expect(await Media.exists({ publicId: shared.publicId })).not.toBeNull();
  });

  it("reorders with an exact permutation and refuses a partial or foreign list", async () => {
    const { agent } = await loginAdmin(url);
    const ids: string[] = [];
    for (const name of ["Uno", "Dos", "Tres"]) {
      ids.push((await agent.post(ADMIN).send({ name }).expect(201)).body.data.id);
    }
    const reversed = [...ids].reverse();
    await agent.patch(`${ADMIN}/order`).send({ ids: reversed }).expect(200);
    const list = await agent.get(ADMIN).expect(200);
    expect(list.body.data.map((s: { id: string }) => s.id)).toEqual(reversed);
    expect(list.body.meta).toMatchObject({ total: 3 });

    const partial = await agent
      .patch(`${ADMIN}/order`)
      .send({ ids: ids.slice(0, 2) })
      .expect(409);
    expect(partial.body.code).toBe("ORDER_MISMATCH");
    await agent
      .patch(`${ADMIN}/order`)
      .send({ ids: [ids[0], ids[1], "0".repeat(24)] })
      .expect(409);
  });

  it("refuses to delete a service used by a project or a lead, and deletes an unused one", async () => {
    const { agent } = await loginAdmin(url);
    const media = await createMedia();
    const used = (await agent.post(ADMIN).send({ name: "Usado" }).expect(201)).body.data.id;
    const byLead = (await agent.post(ADMIN).send({ name: "Con lead" }).expect(201)).body.data.id;
    const free = (
      await agent
        .post(ADMIN)
        .send({ name: "Libre", coverImage: { mediaId: media.id, alt: "x" } })
        .expect(201)
    ).body.data.id;

    await Project.create({ title: "Caso", slug: "caso", services: [used] });
    await Lead.create({
      name: "Ana",
      email: "ana@example.com",
      message: "Hola, me interesa",
      service: byLead,
      privacyAcceptedAt: new Date(),
    });

    expect((await agent.delete(`${ADMIN}/${used}`).expect(409)).body.code).toBe("SERVICE_IN_USE");
    await agent.delete(`${ADMIN}/${byLead}`).expect(409);
    await agent.delete(`${ADMIN}/${free}`).expect(200);
    expect(await Service.exists({ _id: free })).toBeNull();
    await vi.waitFor(() => expect(provider.destroy).toHaveBeenCalledWith(media.publicId, "image"));
    expect(await AuditLog.countDocuments({ action: "SERVICE_DELETED" })).toBe(1);
  });

  it("answers 404 for an unknown id and 400 for a malformed one", async () => {
    const { agent } = await loginAdmin(url);
    expect((await agent.get(`${ADMIN}/${"0".repeat(24)}`).expect(404)).body.code).toBe(
      "RESOURCE_NOT_FOUND",
    );
    await agent.get(`${ADMIN}/not-an-id`).expect(400);
  });
});

describe("public services", () => {
  it("lists only active services in order, without admin fields", async () => {
    await Service.create([
      { name: "B", slug: "b", order: 1 },
      { name: "A", slug: "a", order: 0 },
      { name: "Oculto", slug: "oculto", order: 2, isActive: false },
    ]);
    const response = await request(url).get("/api/v1/services").expect(200);
    expect(response.body.data.map((s: { slug: string }) => s.slug)).toEqual(["a", "b"]);
    expect(response.body.data[0]).not.toHaveProperty("isActive");
    expect(response.body.data[0]).not.toHaveProperty("createdAt");
  });

  it("serves an active service by slug and hides an inactive one behind the same 404", async () => {
    await Service.create([
      { name: "Branding", slug: "branding", order: 0 },
      { name: "Oculto", slug: "oculto", order: 1, isActive: false },
    ]);
    await request(url).get("/api/v1/services/branding").expect(200);
    const hidden = await request(url).get("/api/v1/services/oculto").expect(404);
    const missing = await request(url).get("/api/v1/services/no-existe").expect(404);
    expect(hidden.body).toEqual(missing.body);
  });
});
