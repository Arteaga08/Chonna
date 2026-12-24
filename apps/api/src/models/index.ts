import { AuditLog } from "./audit-log.model.js";
import { Lead } from "./lead.model.js";
import { Media } from "./media.model.js";
import { Project } from "./project.model.js";
import { Service } from "./service.model.js";
import { Session } from "./session.model.js";
import { Settings } from "./settings.model.js";
import { User } from "./user.model.js";

/** Every registered model; `sync-indexes` iterates this list. */
const models = [User, Session, AuditLog, Settings, Service, Project, Media, Lead];

export { models };
