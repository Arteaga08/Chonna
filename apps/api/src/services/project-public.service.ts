import {
  ErrorCode,
  ProjectStatus,
  type PaginationMeta,
  type PublicProject,
  type PublicProjectSummary,
} from "@chonna/shared";
import { logger } from "../config/logger.js";
import { Project } from "../models/project.model.js";
import { Service } from "../models/service.model.js";
import { AppError } from "../utils/app-error.js";
import { buildMeta } from "../utils/parse-list-query.js";
import {
  SERVICE_REF_FIELDS,
  toPublicProject,
  toPublicProjectSummary,
  type PopulatedProject,
} from "./project-dto.js";

/**
 * Public reads: `status: "published"` is part of every query, never filtered afterwards. A draft,
 * archived or missing slug all answer the same 404, so the API never reveals unpublished work.
 */

interface PublicProjectListInput {
  page: number;
  limit: number;
  service?: string;
  featured?: boolean;
}

/**
 * Defense in depth: the publish rule keeps published cases complete, but a malformed document
 * (edited outside the API) is skipped and logged instead of failing the whole public list.
 */
function safeSummary(project: PopulatedProject): PublicProjectSummary[] {
  try {
    return [toPublicProjectSummary(project)];
  } catch (error) {
    logger.error(
      { err: error, projectId: project._id.toString() },
      "Proyecto publicado incompleto",
    );
    return [];
  }
}

async function listPublicProjects(
  input: PublicProjectListInput,
): Promise<{ items: PublicProjectSummary[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = { status: ProjectStatus.PUBLISHED };
  if (input.featured !== undefined) filter.featured = input.featured;
  if (input.service) {
    const service = await Service.findOne({ slug: input.service, isActive: true })
      .select("_id")
      .lean();
    if (!service) return { items: [], meta: buildMeta(0, input) };
    filter.services = service._id;
  }

  const [docs, total] = await Promise.all([
    Project.find(filter)
      .sort({ publishedAt: -1, _id: -1 })
      .skip((input.page - 1) * input.limit)
      .limit(input.limit)
      .populate("services", SERVICE_REF_FIELDS)
      .lean<PopulatedProject[]>(),
    Project.countDocuments(filter),
  ]);
  return { items: docs.flatMap(safeSummary), meta: buildMeta(total, input) };
}

async function getPublicProject(slug: string): Promise<PublicProject> {
  const project = await Project.findOne({ slug, status: ProjectStatus.PUBLISHED })
    .populate("services", SERVICE_REF_FIELDS)
    .lean<PopulatedProject>();
  const notFound = () =>
    new AppError("Ese proyecto no existe", 404, undefined, ErrorCode.RESOURCE_NOT_FOUND);
  if (!project) throw notFound();
  try {
    return toPublicProject(project);
  } catch (error) {
    logger.error(
      { err: error, projectId: project._id.toString() },
      "Proyecto publicado incompleto",
    );
    throw notFound();
  }
}

export { listPublicProjects, getPublicProject };
export type { PublicProjectListInput };
