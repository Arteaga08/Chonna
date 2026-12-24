import type { UserRole } from "@chonna/shared";

declare global {
  namespace Express {
    interface Request {
      /** Set by `protect` from the verified access token and the DB; never from the client. */
      user?: { id: string; role: UserRole };
    }
  }
}

export {};
