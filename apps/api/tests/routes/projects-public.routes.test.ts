import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { Project } from "../../src/models/project.model.js";
import { createService, insertProject } from "../helpers/projects.js";
import { serveAppForFile } from "../helpers/serve-app.js";

const API = "/api/v1/projects";
let url: string;

beforeAll(async () => {
  url = await serveAppForFile(buildApp());
});

describe("public project visibility", () => {
  it("lists only published projects, newest first, never drafts or archived ones", async () => {
    const service = await createService();
    const older = await insertProject([service._id], { publishedAt: new Date("2026-01-01") });
    const newer = await insertProject([service._id], { publishedAt: new Date("2026-06-01") });
    await insertProject([service._id], { status: "draft", publishedAt: null });
    await insertProject([service._id], { status: "archived" });

    const response = await request(url).get(API).expect(200);
    expect(response.body.data.map((p: { slug: string }) => p.slug)).toEqual([
      newer.slug,
      older.slug,
    ]);
    expect(response.body.meta).toMatchObject({ total: 2, page: 1 });
  });

  it("gives a draft, an archived and a missing slug the very same 404", async () => {
    const service = await createService();
    const draft = await insertProject([service._id], { status: "draft", publishedAt: null });
    const archived = await insertProject([service._id], { status: "archived" });

    const draftRes = await request(url).get(`${API}/${draft.slug}`).expect(404);
    const archivedRes = await request(url).get(`${API}/${archived.slug}`).expect(404);
    const missingRes = await request(url).get(`${API}/no-existe`).expect(404);
    expect(draftRes.body).toEqual(missingRes.body);
    expect(archivedRes.body).toEqual(missingRes.body);
  });

  it("serves a published case without internal fields", async () => {
    const service = await createService({ name: "Branding", slug: "branding" });
    const project = await insertProject([service._id], {
      gallery: [{ type: "link", url: "https://behance.net/x", label: "Behance" }],
    });
    const response = await request(url).get(`${API}/${project.slug}`).expect(200);
    const body = response.body.data;
    expect(body).toMatchObject({
      slug: project.slug,
      services: [{ name: "Branding", slug: "branding" }],
      metrics: [{ label: "Alcance", value: "+120%" }],
      gallery: [{ type: "link", url: "https://behance.net/x", label: "Behance" }],
    });
    for (const internal of ["status", "_id", "createdAt", "updatedAt", "__v"]) {
      expect(body).not.toHaveProperty(internal);
    }
  });

  it("filters by an active service slug and hides inactive services from the payload", async () => {
    const branding = await createService({ slug: "branding" });
    const web = await createService({ slug: "desarrollo-web" });
    const hidden = await createService({ slug: "oculto", isActive: false });
    const both = await insertProject([branding._id, hidden._id]);
    await insertProject([web._id]);

    const filtered = await request(url).get(`${API}?service=branding`).expect(200);
    expect(filtered.body.data.map((p: { slug: string }) => p.slug)).toEqual([both.slug]);
    expect(filtered.body.data[0].services.map((s: { slug: string }) => s.slug)).toEqual([
      "branding",
    ]);

    const byInactive = await request(url).get(`${API}?service=oculto`).expect(200);
    expect(byInactive.body.data).toEqual([]);
    const byUnknown = await request(url).get(`${API}?service=no-existe`).expect(200);
    expect(byUnknown.body.meta.total).toBe(0);
  });

  it("filters featured projects and paginates", async () => {
    const service = await createService();
    for (let n = 0; n < 3; n += 1) await insertProject([service._id], { featured: n === 0 });

    const featured = await request(url).get(`${API}?featured=true`).expect(200);
    expect(featured.body.data).toHaveLength(1);

    const page = await request(url).get(`${API}?limit=2&page=2`).expect(200);
    expect(page.body.data).toHaveLength(1);
    expect(page.body.meta).toMatchObject({ total: 3, page: 2, limit: 2, pages: 2 });
  });

  it("skips a malformed published document instead of failing the whole list", async () => {
    const service = await createService();
    const good = await insertProject([service._id]);
    const broken = await insertProject([service._id]);
    await Project.collection.updateOne({ _id: broken._id }, { $set: { cover: null } });

    const list = await request(url).get(API).expect(200);
    expect(list.body.data.map((p: { slug: string }) => p.slug)).toEqual([good.slug]);
    await request(url).get(`${API}/${broken.slug}`).expect(404);
  });

  it("rejects malformed filters with 400 instead of passing them to the database", async () => {
    await request(url).get(`${API}?service=$gt`).expect(400);
    await request(url).get(`${API}?limit=1000`).expect(400);
    await request(url).get(`${API}/Not A Slug`).expect(400);
  });
});
