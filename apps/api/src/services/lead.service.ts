import {
  AdminAction,
  AuditModule,
  ErrorCode,
  LeadStatus,
  type AdminLead,
  type PaginationMeta,
} from "@chonna/shared";
import type { Types } from "mongoose";
import { Lead, LEAD_STATUS_HISTORY_MAX, type LeadAttrs } from "../models/lead.model.js";
import { Service } from "../models/service.model.js";
import type { ActorContext } from "../utils/actor-context.js";
import { toActorRef, type PopulatedActor } from "../utils/actor-ref.js";
import { AppError } from "../utils/app-error.js";
import { buildMeta, escapeRegex } from "../utils/parse-list-query.js";
import { recordAudit } from "./audit.service.js";
import { notifyNewLead } from "./lead-notification.service.js";

/**
 * Leads: public intake (honeypot, notifications) and the admin inbox. Status changes follow a fixed
 * map and are a single conditional write (source status in the filter), so two admins changing the
 * same lead at once can never both succeed or duplicate history.
 */

interface CreateLeadInput {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  service?: string;
  message: string;
  website?: string;
}

interface LeadListInput {
  page: number;
  limit: number;
  status?: LeadStatus;
  service?: string;
  from?: Date;
  to?: Date;
  search?: string;
  sort: "-createdAt" | "createdAt";
}

/** The only previous status each target can come from. */
const SOURCE_STATUS: Record<LeadStatus, LeadStatus> = {
  [LeadStatus.CONTACTED]: LeadStatus.NEW,
  [LeadStatus.ARCHIVED]: LeadStatus.CONTACTED,
  [LeadStatus.NEW]: LeadStatus.ARCHIVED,
};

type PopulatedLead = Omit<LeadAttrs, "service" | "statusHistory"> & {
  _id: Types.ObjectId;
  service: { _id: Types.ObjectId; name: string } | null;
  statusHistory: (Omit<LeadAttrs["statusHistory"][number], "actorId"> & {
    actorId: PopulatedActor | null;
  })[];
};

function toAdminLead(lead: PopulatedLead): AdminLead {
  return {
    id: lead._id.toString(),
    name: lead.name,
    email: lead.email,
    phone: lead.phone ?? null,
    company: lead.company ?? null,
    service: lead.service ? { id: lead.service._id.toString(), name: lead.service.name } : null,
    message: lead.message,
    status: lead.status,
    statusHistory: (lead.statusHistory ?? []).map((change) => ({
      from: change.from,
      to: change.to,
      changedAt: change.changedAt.toISOString(),
      actor: toActorRef(change.actorId),
    })),
    privacyAcceptedAt: lead.privacyAcceptedAt.toISOString(),
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

function notFound(): AppError {
  return new AppError("Ese prospecto no existe", 404, undefined, ErrorCode.RESOURCE_NOT_FOUND);
}

function emptyToNull(value: string | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Stores a lead and fires the alerts. A filled honeypot returns without storing or notifying; the
 * controller answers the same either way, so a bot cannot tell it was discarded.
 */
async function createLead(input: CreateLeadInput): Promise<void> {
  if (input.website && input.website.trim().length > 0) return;

  let service: { _id: Types.ObjectId; name: string } | null = null;
  if (input.service) {
    service = await Service.findOne({ _id: input.service, isActive: true }).select("name").lean();
    if (!service) {
      throw new AppError("Revisa los datos enviados", 400, {
        service: "Ese servicio no está disponible, elige otro",
      });
    }
  }

  const lead = await Lead.create({
    name: input.name,
    email: input.email,
    phone: emptyToNull(input.phone),
    company: emptyToNull(input.company),
    service: service?._id ?? null,
    message: input.message,
    status: LeadStatus.NEW,
    privacyAcceptedAt: new Date(),
  });

  notifyNewLead({
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    company: lead.company,
    serviceName: service?.name ?? null,
    message: lead.message,
    createdAt: lead.createdAt,
  });
}

async function listLeads(
  input: LeadListInput,
): Promise<{ items: AdminLead[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = {};
  if (input.status) filter.status = input.status;
  if (input.service) filter.service = input.service;
  if (input.from || input.to) {
    filter.createdAt = {
      ...(input.from ? { $gte: input.from } : {}),
      ...(input.to ? { $lte: input.to } : {}),
    };
  }
  if (input.search) {
    const pattern = new RegExp(escapeRegex(input.search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }, { company: pattern }];
  }
  const direction = input.sort === "createdAt" ? 1 : -1;

  const [docs, total] = await Promise.all([
    Lead.find(filter)
      .sort({ createdAt: direction, _id: direction })
      .skip((input.page - 1) * input.limit)
      .limit(input.limit)
      .populate("service", "name")
      .populate("statusHistory.actorId", "firstName paternalLastName")
      .lean<PopulatedLead[]>(),
    Lead.countDocuments(filter),
  ]);
  return { items: docs.map(toAdminLead), meta: buildMeta(total, input) };
}

async function getLead(id: string): Promise<AdminLead> {
  const lead = await Lead.findById(id)
    .populate("service", "name")
    .populate("statusHistory.actorId", "firstName paternalLastName")
    .lean<PopulatedLead>();
  if (!lead) throw notFound();
  return toAdminLead(lead);
}

async function updateLeadStatus(
  id: string,
  status: LeadStatus,
  actor: ActorContext,
): Promise<AdminLead> {
  const from = SOURCE_STATUS[status];
  const updated = await Lead.findOneAndUpdate(
    { _id: id, status: from },
    {
      $set: { status },
      $push: {
        statusHistory: {
          $each: [{ from, to: status, changedAt: new Date(), actorId: actor.actorId }],
          $slice: -LEAD_STATUS_HISTORY_MAX,
        },
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    const current = await Lead.findById(id).select("status").lean();
    if (!current) throw notFound();
    throw new AppError(
      "Ese cambio de estado no es posible desde el estado actual",
      409,
      undefined,
      ErrorCode.INVALID_STATUS_TRANSITION,
    );
  }

  await recordAudit({
    module: AuditModule.LEADS,
    action: AdminAction.LEAD_STATUS_CHANGED,
    actorId: actor.actorId,
    targetId: id,
    ip: actor.ip,
    userAgent: actor.userAgent,
    metadata: { from, to: status },
  });
  return getLead(id);
}

export { createLead, listLeads, getLead, updateLeadStatus };
export type { CreateLeadInput, LeadListInput };
