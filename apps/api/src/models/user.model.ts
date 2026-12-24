import bcrypt from "bcrypt";
import { Schema, model, type HydratedDocument, type Model } from "mongoose";
import { UserRole } from "@chonna/shared";

/**
 * Admin account (the only kind: created by script, no registration).
 *
 * `password` and `twoFactor.secret` are `select: false` (BACKEND_SECURITY §1-2): load them
 * explicitly with `.select("+password")` / `.select("+twoFactor.secret")` only where needed.
 * `sessionVersion` is bumped to kill every access token already issued (JWTs are not revocable
 * by themselves).
 */

const SALT_ROUNDS = 12;

interface TwoFactorSubdocument {
  secret?: string;
  enabled: boolean;
  pendingSince?: Date;
  /** Code attempts in the current window (counted BEFORE verifying). */
  failedAttempts?: number;
  failureWindowStart?: Date;
  /** While in the future no code is verified, not even the right one. */
  lockedUntil?: Date;
  /** Last accepted TOTP time step: a code of that step or older is never accepted again. */
  lastUsedStep?: number;
}

interface UserAttrs {
  email: string;
  password: string;
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  role: UserRole;
  sessionVersion: number;
  twoFactor: TwoFactorSubdocument;
  createdAt: Date;
  updatedAt: Date;
}

interface UserMethods {
  comparePassword(candidate: string): Promise<boolean>;
}

type UserDocument = HydratedDocument<UserAttrs, UserMethods>;
type UserModel = Model<UserAttrs, object, UserMethods>;

const twoFactorSchema = new Schema<TwoFactorSubdocument>(
  {
    secret: { type: String, select: false },
    enabled: { type: Boolean, default: false },
    pendingSince: { type: Date },
    failedAttempts: { type: Number },
    failureWindowStart: { type: Date },
    lockedUntil: { type: Date },
    lastUsedStep: { type: Number },
  },
  { _id: false },
);

const userSchema = new Schema<UserAttrs, UserModel, UserMethods>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    paternalLastName: { type: String, required: true, trim: true, maxlength: 80 },
    maternalLastName: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, enum: Object.values(UserRole), default: UserRole.ADMIN },
    sessionVersion: { type: Number, default: 0 },
    twoFactor: { type: twoFactorSchema, default: () => ({ enabled: false }) },
  },
  { timestamps: true },
);

userSchema.pre("save", async function hashPasswordIfModified() {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.comparePassword = function comparePassword(candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

const User = model<UserAttrs, UserModel>("User", userSchema);

export { User, SALT_ROUNDS };
export type { UserDocument, UserAttrs, TwoFactorSubdocument };
