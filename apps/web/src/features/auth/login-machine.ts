import type { LoginNextStep } from "@chonna/shared";
import type { ApiFailure } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";

/** Pure state of the login: credentials -> (code | enrollment). The screens only render it. */

type LoginStep = "credentials" | "twoFactor" | "enroll";

interface LoginState {
  step: LoginStep;
  notice: string | undefined;
}

type LoginAction =
  { type: "login-succeeded"; next: LoginNextStep } | { type: "restart"; notice?: string };

const initialLoginState: LoginState = { step: "credentials", notice: undefined };

function loginReducer(_state: LoginState, action: LoginAction): LoginState {
  switch (action.type) {
    case "login-succeeded":
      return { step: action.next === "twoFactor" ? "twoFactor" : "enroll", notice: undefined };
    case "restart":
      return { step: "credentials", notice: action.notice };
  }
}

interface StepFailure {
  /** The pending login is gone or unusable: go back to the first step. */
  restart: boolean;
  formError: string | undefined;
  fieldErrors: Record<string, string>;
}

function describeStepFailure(failure: ApiFailure): StepFailure {
  const { fieldErrors, formError } = toFormErrors(failure);
  return { restart: failure.code === "PENDING_LOGIN_MISSING", formError, fieldErrors };
}

const RESUME_MARKER_KEY = "chonna.admin.resume";

/**
 * One silent refresh per visit to the login. The marker is set before trying and cleared on
 * failure, so refresh -> guard rejects -> login can never loop.
 */
function shouldAttemptResume(marker: string | null): boolean {
  return marker === null;
}

export {
  loginReducer,
  initialLoginState,
  describeStepFailure,
  shouldAttemptResume,
  RESUME_MARKER_KEY,
};
export type { LoginState, LoginAction, LoginStep, StepFailure };
