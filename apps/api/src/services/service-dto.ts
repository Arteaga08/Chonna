import type { AdminService, PublicService } from "@chonna/shared";
import type { ServiceAttrs } from "../models/service.model.js";
import { toMediaAssetDto } from "./media-dto.js";

type ServiceLike = ServiceAttrs & { _id: { toString(): string } };

function toPublicService(service: ServiceLike): PublicService {
  return {
    id: service._id.toString(),
    name: service.name,
    slug: service.slug,
    tagline: service.tagline ?? "",
    description: service.description ?? "",
    coverImage: toMediaAssetDto(service.coverImage),
    order: service.order,
  };
}

function toAdminService(service: ServiceLike): AdminService {
  return {
    ...toPublicService(service),
    isActive: service.isActive,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

export { toPublicService, toAdminService };
