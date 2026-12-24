import type { Request, Response } from "express";
import type { ImageFolder } from "@chonna/shared";
import * as mediaService from "../services/media.service.js";
import * as uploadService from "../services/upload.service.js";
import * as videoService from "../services/video.service.js";
import { actorContext } from "../utils/actor-context.js";
import { asyncHandler } from "../utils/async-handler.js";
import { sendResponse } from "../utils/send-response.js";

const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  const media = await uploadService.uploadImage(
    { buffer: (req.file as Express.Multer.File).buffer, folder: req.body.folder as ImageFolder },
    actorContext(req),
  );
  sendResponse(res, 201, "Imagen subida", media);
});

const createVideoSignature = asyncHandler(async (_req: Request, res: Response) => {
  sendResponse(res, 200, "Firma para subir el video", videoService.createVideoSignature());
});

const registerVideo = asyncHandler(async (req: Request, res: Response) => {
  const media = await videoService.registerVideo(req.body.publicId, actorContext(req));
  sendResponse(res, 201, "Video registrado", media);
});

const remove = asyncHandler(async (req: Request, res: Response) => {
  await mediaService.deleteMedia(req.params.id as string, actorContext(req));
  sendResponse(res, 200, "Archivo eliminado", null);
});

export { uploadImage, createVideoSignature, registerVideo, remove };
