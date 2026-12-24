import type { ProjectStatus } from "../enums/project-status.js";
import type { MediaAsset, MediaItem } from "./media.js";
import type { ServiceRef } from "./service.js";

interface ProjectMetric {
  label: string;
  value: string;
}

interface ProjectClient {
  name: string;
  logo: MediaAsset | null;
}

/** Card shown in public listings. */
interface PublicProjectSummary {
  slug: string;
  title: string;
  services: ServiceRef[];
  client: ProjectClient;
  year: number;
  summary: string;
  cover: MediaAsset;
  featured: boolean;
  publishedAt: string;
}

/** Full public case study. */
interface PublicProject extends PublicProjectSummary {
  challenge: string;
  solution: string;
  results: string;
  metrics: ProjectMetric[];
  gallery: MediaItem[];
  externalUrl: string | null;
}

/** Admin view: every field, any status. Optional fields stay empty/null in drafts. */
interface AdminProject {
  id: string;
  slug: string;
  title: string;
  services: ServiceRef[];
  client: ProjectClient;
  year: number | null;
  summary: string;
  challenge: string;
  solution: string;
  results: string;
  metrics: ProjectMetric[];
  cover: MediaAsset | null;
  gallery: MediaItem[];
  externalUrl: string | null;
  status: ProjectStatus;
  featured: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type { ProjectMetric, ProjectClient, PublicProjectSummary, PublicProject, AdminProject };
