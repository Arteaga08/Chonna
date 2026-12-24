import type { Request, Response } from "express";
import * as settingsService from "../services/settings.service.js";
import { actorContext } from "../utils/actor-context.js";
import { asyncHandler } from "../utils/async-handler.js";
import { sendResponse } from "../utils/send-response.js";

const getPublicSettings = asyncHandler(async (_req: Request, res: Response) => {
  sendResponse(res, 200, "Ajustes públicos", await settingsService.getPublicSettings());
});

const getSettings = asyncHandler(async (_req: Request, res: Response) => {
  sendResponse(res, 200, "Ajustes", await settingsService.getSettings());
});

const updateContactSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await settingsService.updateContactSettings(req.body, actorContext(req));
  sendResponse(res, 200, "Datos de contacto actualizados", settings);
});

export { getPublicSettings, getSettings, updateContactSettings };
