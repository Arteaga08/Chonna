import { AuditLog } from "./audit-log.model.js";
import { Session } from "./session.model.js";
import { User } from "./user.model.js";

/** Every registered model; `sync-indexes` iterates this list. */
const models = [User, Session, AuditLog];

export { models };
