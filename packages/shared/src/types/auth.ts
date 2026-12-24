import type { UserRole } from "../enums/user-role.js";

/** The only user fields that cross to the client. */
interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  role: UserRole;
}

/** After a correct password the client must still complete a second step. */
type LoginNextStep = "twoFactor" | "twoFactorSetup";

interface LoginResponse {
  next: LoginNextStep;
}

interface TwoFactorEnrollment {
  otpauthUrl: string;
  qrCodeDataUrl: string;
  manualEntryKey: string;
}

interface AuthSessionResponse {
  user: PublicUser;
}

export type { PublicUser, LoginNextStep, LoginResponse, TwoFactorEnrollment, AuthSessionResponse };
