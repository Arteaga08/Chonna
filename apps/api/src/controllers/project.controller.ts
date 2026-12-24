import type { Request, Response } from "express";
import * as projectGalleryService from "../services/project-gallery.service.js";
import * as projectPublicService from "../services/project-public.service.js";
import * as projectService from "../services/project.service.js";
import { actorContext } from "../utils/actor-context.js";
import { asyncHandler } from "../utils/async-handler.js";
import { sendResponse } from "../utils/send-response.js";

/** Thin controllers: params, query and body arrive already validated. */

function idParam(req: Request): string {
  return req.params.id as string;
}

const listPublic = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as projectPublicService.PublicProjectListInput;
  const { items, meta } = await projectPublicService.listPublicProjects(query);
  sendResponse(res, 200, "Proyectos", items, meta);
});

const getPublic = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectPublicService.getPublicProject(req.params.slug as string);
  sendResponse(res, 200, "Proyecto", project);
});

const listAdmin = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as projectService.AdminProjectListInput;
  const { items, meta } = await projectService.listAdminProjects(query);
  sendResponse(res, 200, "Proyectos", items, meta);
});

const getAdmin = asyncHandler(async (req: Request, res: Response) => {
  sendResponse(res, 200, "Proyecto", await projectService.loadAdminProject(idParam(req)));
});

const create = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.createProject(req.body, actorContext(req));
  sendResponse(res, 201, "Proyecto creado como borrador", project);
});

const update = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.updateProject(idParam(req), req.body, actorContext(req));
  sendResponse(res, 200, "Proyecto actualizado", project);
});

const publish = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.publishProject(idParam(req), actorContext(req));
  sendResponse(res, 200, "Proyecto publicado", project);
});

const archive = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.archiveProject(idParam(req), actorContext(req));
  sendResponse(res, 200, "Proyecto archivado", project);
});

const remove = asyncHandler(async (req: Request, res: Response) => {
  await projectService.deleteProject(idParam(req), actorContext(req));
  sendResponse(res, 200, "Proyecto eliminado", null);
});

const addGalleryItem = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectGalleryService.addGalleryItem(
    idParam(req),
    req.body,
    actorContext(req),
  );
  sendResponse(res, 201, "Elemento agregado a la galería", project);
});

const removeGalleryItem = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectGalleryService.removeGalleryItem(
    idParam(req),
    req.params.itemId as string,
    actorContext(req),
  );
  sendResponse(res, 200, "Elemento quitado de la galería", project);
});

const reorderGallery = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectGalleryService.reorderGallery(
    idParam(req),
    req.body.ids,
    actorContext(req),
  );
  sendResponse(res, 200, "Orden de la galería actualizado", project);
});

export {
  listPublic,
  getPublic,
  listAdmin,
  getAdmin,
  create,
  update,
  publish,
  archive,
  remove,
  addGalleryItem,
  removeGalleryItem,
  reorderGallery,
};
