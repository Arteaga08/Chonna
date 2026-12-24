import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../src/app.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { Media } from "../../src/models/media.model.js";
import { Project } from "../../src/models/project.model.js";
import { __setMediaProviderForTests } from "../../src/services/media-provider.js";
import { __setRevalidationForTests } from "../../src/services/revalidation.service.js";
import { loginAdmin } from "../helpers/admin-session.js";
import { createFakeProvider, createMedia } from "../helpers/media.js";
import { createService } from "../helpers/projects.js";
import { serveAppForFile } from "../helpers/serve-app.js";

const ADMIN = "/api/v1/admin/projects";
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

async function completeBody() {
  const service = await createService();
  const cover = await createMedia();
  return {
    service,
    cover,
    body: {
      title: "Campaña Verano",
      services: [service.id],
      client: { name: "Café Durango" },
      year: 2026,
      summary: "Campaña UGC para la temporada de verano",
      cover: { mediaId: cover.id, alt: "Creadora con un café" },
    },
  };
}

describe("admin projects: access", () => {
  it("requires an authenticated admin on every route", async () => {
    const id = "0".repeat(24);
    const anonymous = request(url);
    expect((await anonymous.get(ADMIN)).status).toBe(401);
    expect((await anonymous.post(ADMIN).send({ title: "x" })).status).toBe(401);
    expect((await anonymous.patch(`${ADMIN}/${id}`).send({ title: "x" })).status).toBe(401);
    expect((await anonymous.post(`${ADMIN}/${id}/publish`)).status).toBe(401);
    expect((await anonymous.delete(`${ADMIN}/${id}`)).status).toBe(401);
  });
});

describe("admin projects: create and update", () => {
  it("creates a draft with a derived slug and copies assets from the registry", async () => {
    const { agent } = await loginAdmin(url);
    const { body, cover } = await completeBody();
    const created = await agent
      .post(ADMIN)
      .send({ ...body, status: "published", slug: "x" })
      .expect(201);
    expect(created.body.data).toMatchObject({
      slug: "campana-verano",
      status: "draft",
      publishedAt: null,
      cover: { publicId: cover.publicId, alt: "Creadora con un café" },
      client: { name: "Café Durango", logo: null },
    });
    expect(await AuditLog.countDocuments({ action: "PROJECT_CREATED", module: "projects" })).toBe(
      1,
    );
    expect(revalidateFetch).not.toHaveBeenCalled();
  });

  it("accepts a minimal draft with only a title", async () => {
    const { agent } = await loginAdmin(url);
    const created = await agent.post(ADMIN).send({ title: "Idea" }).expect(201);
    expect(created.body.data).toMatchObject({
      slug: "idea",
      services: [],
      cover: null,
      year: null,
    });
  });

  it("refuses unknown services, a video as client logo and too many metrics", async () => {
    const { agent } = await loginAdmin(url);
    const video = await createMedia("video");
    const unknown = await agent
      .post(ADMIN)
      .send({ title: "Caso X", services: ["0".repeat(24)] })
      .expect(400);
    expect(unknown.body.errors).toHaveProperty("services");

    await agent
      .post(ADMIN)
      .send({ title: "Caso X", client: { name: "C", logo: { mediaId: video.id, alt: "x" } } })
      .expect(400);

    const metrics = Array.from({ length: 7 }, (_, n) => ({ label: `M${n}`, value: "1" }));
    await agent.post(ADMIN).send({ title: "Caso X", metrics }).expect(400);
  });

  it("accepts a video cover", async () => {
    const { agent } = await loginAdmin(url);
    const video = await createMedia("video");
    const created = await agent
      .post(ADMIN)
      .send({ title: "Reel", cover: { mediaId: video.id } })
      .expect(201);
    expect(created.body.data.cover).toMatchObject({ resourceType: "video", duration: 30 });
  });

  it("regenerates the slug while never published, and freezes it after the first publish", async () => {
    const { agent } = await loginAdmin(url);
    const { body } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;

    const renamed = await agent
      .patch(`${ADMIN}/${id}`)
      .send({ title: "Campaña Otoño" })
      .expect(200);
    expect(renamed.body.data.slug).toBe("campana-otono");

    await agent.post(`${ADMIN}/${id}/publish`).expect(200);
    await agent.post(`${ADMIN}/${id}/archive`).expect(200);
    const frozen = await agent
      .patch(`${ADMIN}/${id}`)
      .send({ title: "Campaña Invierno" })
      .expect(200);
    expect(frozen.body.data).toMatchObject({ title: "Campaña Invierno", slug: "campana-otono" });
  });

  it("replaces the cover and releases the old asset", async () => {
    const { agent } = await loginAdmin(url);
    const { body, cover } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    const next = await createMedia();
    await agent
      .patch(`${ADMIN}/${id}`)
      .send({ cover: { mediaId: next.id, alt: "Nueva" } })
      .expect(200);
    expect(provider.destroy).toHaveBeenCalledWith(cover.publicId, "image");
    expect(await Media.exists({ publicId: cover.publicId })).toBeNull();
  });

  it("revalidates the list and the case page when a published project is edited", async () => {
    const { agent } = await loginAdmin(url);
    const { body } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    await agent.post(`${ADMIN}/${id}/publish`).expect(200);
    revalidateFetch.mockClear();

    await agent.patch(`${ADMIN}/${id}`).send({ summary: "Nuevo resumen" }).expect(200);
    await vi.waitFor(() =>
      expect(revalidatedTags()).toEqual(
        expect.arrayContaining(["projects", "project:campana-verano"]),
      ),
    );
  });

  it("refuses an edit that would leave a published project incomplete, keeping the site up", async () => {
    const { agent } = await loginAdmin(url);
    const { body } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    await agent.post(`${ADMIN}/${id}/publish`).expect(200);

    const noCover = await agent.patch(`${ADMIN}/${id}`).send({ cover: null }).expect(422);
    expect(noCover.body.code).toBe("PROJECT_NOT_PUBLISHABLE");
    expect(noCover.body.errors).toHaveProperty("cover");
    const several = await agent
      .patch(`${ADMIN}/${id}`)
      .send({ year: null, summary: "", services: [], client: { name: "" } })
      .expect(422);
    expect(Object.keys(several.body.errors).sort()).toEqual(
      ["client.name", "services", "summary", "year"].sort(),
    );

    expect((await Project.findById(id).lean())?.cover).not.toBeNull();
    await request(url).get("/api/v1/projects").expect(200);
    await request(url).get("/api/v1/projects/campana-verano").expect(200);

    await agent.patch(`${ADMIN}/${id}`).send({ summary: "Otro resumen válido" }).expect(200);
    await agent.post(`${ADMIN}/${id}/archive`).expect(200);
    await agent.patch(`${ADMIN}/${id}`).send({ cover: null }).expect(200);
  });

  it("accepts long texts thanks to the 64 kb admin body limit", async () => {
    const { agent } = await loginAdmin(url);
    const long = "á".repeat(4000);
    await agent
      .post(ADMIN)
      .send({ title: "Largo", challenge: long, solution: long, results: long })
      .expect(201);
  });
});

describe("admin projects: publish and archive", () => {
  it("refuses to publish an incomplete project and lists every missing field", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Idea" }).expect(201)).body.data.id;
    const response = await agent.post(`${ADMIN}/${id}/publish`).expect(422);
    expect(response.body.code).toBe("PROJECT_NOT_PUBLISHABLE");
    expect(Object.keys(response.body.errors).sort()).toEqual(
      ["client.name", "cover", "services", "summary", "year"].sort(),
    );
    expect((await Project.findById(id).lean())?.status).toBe("draft");
  });

  it("publishes, sets publishedAt once, and keeps it when republished after archiving", async () => {
    const { agent } = await loginAdmin(url);
    const { body } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;

    const published = await agent.post(`${ADMIN}/${id}/publish`).expect(200);
    const firstPublishedAt = published.body.data.publishedAt as string;
    expect(published.body.data.status).toBe("published");
    expect(firstPublishedAt).toBeTruthy();
    await vi.waitFor(() =>
      expect(revalidatedTags()).toEqual(
        expect.arrayContaining(["projects", "project:campana-verano"]),
      ),
    );

    const twice = await agent.post(`${ADMIN}/${id}/publish`).expect(409);
    expect(twice.body.code).toBe("INVALID_STATUS_TRANSITION");

    await agent.post(`${ADMIN}/${id}/archive`).expect(200);
    const again = await agent.post(`${ADMIN}/${id}/publish`).expect(200);
    expect(again.body.data.publishedAt).toBe(firstPublishedAt);

    const actions = (await AuditLog.find({ module: "projects" }).lean()).map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining(["PROJECT_PUBLISHED", "PROJECT_ARCHIVED", "PROJECT_PUBLISHED"]),
    );
  });

  it("refuses to publish when a referenced service was deleted behind its back", async () => {
    const { agent } = await loginAdmin(url);
    const { body, service } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    await service.deleteOne();
    const response = await agent.post(`${ADMIN}/${id}/publish`).expect(422);
    expect(response.body.errors).toHaveProperty("services");
  });

  it("refuses to archive an already archived project", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Idea" }).expect(201)).body.data.id;
    await agent.post(`${ADMIN}/${id}/archive`).expect(200);
    const response = await agent.post(`${ADMIN}/${id}/archive`).expect(409);
    expect(response.body.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("lets only one of two concurrent publishes win", async () => {
    const { agent } = await loginAdmin(url);
    const { body } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    const results = await Promise.all([
      agent.post(`${ADMIN}/${id}/publish`),
      agent.post(`${ADMIN}/${id}/publish`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await AuditLog.countDocuments({ action: "PROJECT_PUBLISHED" })).toBe(1);
  });
});

describe("admin projects: list, delete", () => {
  it("lists every status with filters and escaped search", async () => {
    const { agent } = await loginAdmin(url);
    const { body, service } = await completeBody();
    const published = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    await agent.post(`${ADMIN}/${published}/publish`).expect(200);
    await agent.post(ADMIN).send({ title: "Borrador (beta)", featured: true }).expect(201);

    expect((await agent.get(ADMIN).expect(200)).body.meta.total).toBe(2);
    const drafts = await agent.get(`${ADMIN}?status=draft`).expect(200);
    expect(drafts.body.data.map((p: { title: string }) => p.title)).toEqual(["Borrador (beta)"]);
    const byService = await agent.get(`${ADMIN}?service=${service.id}`).expect(200);
    expect(byService.body.meta.total).toBe(1);
    expect((await agent.get(`${ADMIN}?featured=true`).expect(200)).body.meta.total).toBe(1);
    const search = await agent.get(`${ADMIN}?search=${encodeURIComponent("(beta)")}`).expect(200);
    expect(search.body.meta.total).toBe(1);
    const byClient = await agent.get(`${ADMIN}?search=durango`).expect(200);
    expect(byClient.body.meta.total).toBe(1);
    await agent.get(`${ADMIN}?status=deleted`).expect(400);
  });

  it("refuses to delete a published project and deletes a draft releasing its assets", async () => {
    const { agent } = await loginAdmin(url);
    const { body, cover } = await completeBody();
    const id = (await agent.post(ADMIN).send(body).expect(201)).body.data.id;
    await agent.post(`${ADMIN}/${id}/publish`).expect(200);

    const refused = await agent.delete(`${ADMIN}/${id}`).expect(409);
    expect(refused.body.code).toBe("INVALID_STATUS_TRANSITION");

    await agent.post(`${ADMIN}/${id}/archive`).expect(200);
    await agent.delete(`${ADMIN}/${id}`).expect(200);
    expect(await Project.exists({ _id: id })).toBeNull();
    expect(provider.destroy).toHaveBeenCalledWith(cover.publicId, "image");
    expect(await AuditLog.countDocuments({ action: "PROJECT_DELETED" })).toBe(1);
    await agent.delete(`${ADMIN}/${id}`).expect(404);
  });
});

describe("admin projects: gallery", () => {
  it("adds images, videos and links, removes one and releases its asset", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Galería" }).expect(201)).body.data.id;
    const image = await createMedia();
    const video = await createMedia("video");

    await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "image", mediaId: image.id, alt: "Foto" })
      .expect(201);
    await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "video", mediaId: video.id })
      .expect(201);
    const withLink = await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "link", url: "https://www.behance.net/chonna", label: "Behance" })
      .expect(201);
    const gallery = withLink.body.data.gallery as { id: string; type: string }[];
    expect(gallery.map((g) => g.type)).toEqual(["image", "video", "link"]);

    await agent.delete(`${ADMIN}/${id}/gallery/${gallery[0]!.id}`).expect(200);
    expect(provider.destroy).toHaveBeenCalledWith(image.publicId, "image");
    await agent.delete(`${ADMIN}/${id}/gallery/${gallery[0]!.id}`).expect(404);
  });

  it("validates items: wrong media type, http link", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Galería" }).expect(201)).body.data.id;
    const image = await createMedia();
    await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "video", mediaId: image.id })
      .expect(400);
    await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "link", url: "http://inseguro.com" })
      .expect(400);
  });

  it("accepts gallery images and project images without alt text", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Sin alt" }).expect(201)).body.data.id;
    const image = await createMedia();
    const item = await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "image", mediaId: image.id })
      .expect(201);
    expect(JSON.stringify(item.body.data)).toContain('"alt":""');
    const cover = await createMedia();
    const patched = await agent
      .patch(`${ADMIN}/${id}`)
      .send({
        cover: { mediaId: cover.id },
        client: { name: "Acme", logo: { mediaId: (await createMedia()).id } },
      })
      .expect(200);
    expect(patched.body.data.cover.alt).toBe("");
    expect(patched.body.data.client.logo.alt).toBe("");
  });

  it("caps the gallery at 30 items", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Llena" }).expect(201)).body.data.id;
    await Project.updateOne(
      { _id: id },
      {
        $set: {
          gallery: Array.from({ length: 30 }, (_, n) => ({
            type: "link",
            url: `https://x.com/${n}`,
            label: null,
          })),
        },
      },
    );
    const response = await agent
      .post(`${ADMIN}/${id}/gallery`)
      .send({ type: "link", url: "https://x.com/31" })
      .expect(409);
    expect(response.body.code).toBe("GALLERY_FULL");
  });

  it("reorders with an exact permutation of the item ids", async () => {
    const { agent } = await loginAdmin(url);
    const id = (await agent.post(ADMIN).send({ title: "Orden" }).expect(201)).body.data.id;
    for (const n of [1, 2, 3]) {
      await agent
        .post(`${ADMIN}/${id}/gallery`)
        .send({ type: "link", url: `https://x.com/${n}`, label: `L${n}` })
        .expect(201);
    }
    const current = (await agent.get(`${ADMIN}/${id}`).expect(200)).body.data.gallery as {
      id: string;
    }[];
    const reversed = current.map((g) => g.id).reverse();

    const reordered = await agent
      .patch(`${ADMIN}/${id}/gallery/order`)
      .send({ ids: reversed })
      .expect(200);
    expect(reordered.body.data.gallery.map((g: { label: string }) => g.label)).toEqual([
      "L3",
      "L2",
      "L1",
    ]);

    const partial = await agent
      .patch(`${ADMIN}/${id}/gallery/order`)
      .send({ ids: reversed.slice(0, 2) })
      .expect(409);
    expect(partial.body.code).toBe("ORDER_MISMATCH");
    expect(await AuditLog.countDocuments({ action: "PROJECT_GALLERY_REORDERED" })).toBe(1);
  });
});
