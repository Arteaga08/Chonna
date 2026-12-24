import type { Request, Response } from "express";
import * as servicePublicService from "../services/service-public.service.js";
import * as serviceService from "../services/service.service.js";
import { actorContext } from "../utils/actor-context.js";
import { asyncHandler } from "../utils/async-handler.js";
import { sendResponse } from "../utils/send-response.js";

/** Thin controllers: params and body arrive already validated. */

function idParam(req: Request): string {
  return req.params.id as string;
}

const listPublic = asyncHandler(async (_req: Request, res: Response) => {
  sendResponse(res, 200, "Servicios", await servicePublicService.listPublicServices());
});

const getPublic = asyncHandler(async (req: Request, res: Response) => {
  const service = await servicePublicService.getPublicService(req.params.slug as string);
  sendResponse(res, 200, "Servicio", service);
});

const listAdmin = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as { page: number; limit: number };
  const { items, meta } = await serviceService.listAdminServices(query);
  sendResponse(res, 200, "Servicios", items, meta);
});

const getAdmin = asyncHandler(async (req: Request, res: Response) => {
  sendResponse(res, 200, "Servicio", await serviceService.getAdminService(idParam(req)));
});

const create = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.createService(req.body, actorContext(req));
  sendResponse(res, 201, "Servicio creado", service);
});

const update = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.updateService(idParam(req), req.body, actorContext(req));
  sendResponse(res, 200, "Servicio actualizado", service);
});

const remove = asyncHandler(async (req: Request, res: Response) => {
  await serviceService.deleteService(idParam(req), actorContext(req));
  sendResponse(res, 200, "Servicio eliminado", null);
});

const reorder = asyncHandler(async (req: Request, res: Response) => {
  const services = await serviceService.reorderServices(req.body.ids, actorContext(req));
  sendResponse(res, 200, "Orden de servicios actualizado", services);
});

export { listPublic, getPublic, listAdmin, getAdmin, create, update, remove, reorder };
