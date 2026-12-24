import type { MediaAsset } from "./media.js";

interface PublicService {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  coverImage: MediaAsset | null;
  order: number;
}

interface AdminService extends PublicService {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Minimal reference to a service embedded in other resources. */
interface ServiceRef {
  id: string;
  name: string;
  slug: string;
}

export type { PublicService, AdminService, ServiceRef };
