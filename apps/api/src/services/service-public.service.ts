import { ErrorCode, type PublicService } from "@chonna/shared";
import { Service } from "../models/service.model.js";
import { AppError } from "../utils/app-error.js";
import { toPublicService } from "./service-dto.js";

/** Public reads: active services only. An inactive slug gets the same 404 as a missing one. */

async function listPublicServices(): Promise<PublicService[]> {
  const docs = await Service.find({ isActive: true }).sort({ order: 1, _id: 1 }).lean();
  return docs.map(toPublicService);
}

async function getPublicService(slug: string): Promise<PublicService> {
  const service = await Service.findOne({ slug, isActive: true }).lean();
  if (!service) {
    throw new AppError("Ese servicio no existe", 404, undefined, ErrorCode.RESOURCE_NOT_FOUND);
  }
  return toPublicService(service);
}

export { listPublicServices, getPublicService };
