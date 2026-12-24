import type { Request, Response } from "express";
import * as leadService from "../services/lead.service.js";
import { actorContext } from "../utils/actor-context.js";
import { asyncHandler } from "../utils/async-handler.js";
import { sendResponse } from "../utils/send-response.js";

/** Same answer whether the lead was stored or dropped by the honeypot. */
const create = asyncHandler(async (req: Request, res: Response) => {
  await leadService.createLead(req.body);
  sendResponse(res, 201, "¡Gracias! Recibimos tu mensaje y te contactaremos muy pronto.", null);
});

const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as leadService.LeadListInput;
  const { items, meta } = await leadService.listLeads(query);
  sendResponse(res, 200, "Prospectos", items, meta);
});

const get = asyncHandler(async (req: Request, res: Response) => {
  sendResponse(res, 200, "Prospecto", await leadService.getLead(req.params.id as string));
});

const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const lead = await leadService.updateLeadStatus(
    req.params.id as string,
    req.body.status,
    actorContext(req),
  );
  sendResponse(res, 200, "Estado del prospecto actualizado", lead);
});

export { create, list, get, updateStatus };
