import type { ApiFailure } from "@/lib/client/api";
import { toFormErrors } from "@/lib/client/form-errors";
import { mapFieldToSection, type SectionId } from "./project-payload";

interface ErrorSummaryItem {
  key: string;
  message: string;
  section: SectionId;
  href: string;
}

const SECTION_ORDER: SectionId[] = ["datos", "caso", "metricas", "imagenes"];

function summarizeFieldErrors(errors: Record<string, string> | undefined): ErrorSummaryItem[] {
  const items = Object.entries(errors ?? {}).map(([key, message]) => {
    const section = mapFieldToSection(key);
    return { key, message, section, href: `#${section}` };
  });
  return items.sort((a, b) => SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section));
}

type FailureKind = "validation" | "conflict" | "stale" | "error";
type FailureContext = "save" | "status";

interface ProjectFailure {
  kind: FailureKind;
  fieldErrors: Record<string, string>;
  message: string;
}

const CONFLICT_MESSAGE = "Este proyecto cambió mientras lo editabas. Tus cambios siguen aquí.";

/**
 * Reads a failed project call. A 409 while saving means someone published/archived it in between:
 * the screen keeps what was typed and offers "Ver la versión actual". A 409 on publish/archive/delete
 * only means the view was stale.
 */
function classifyProjectFailure(
  failure: ApiFailure,
  context: FailureContext = "save",
): ProjectFailure {
  const { fieldErrors, formError } = toFormErrors(failure);
  if (failure.status === 409 && failure.code === "INVALID_STATUS_TRANSITION") {
    return context === "save"
      ? { kind: "conflict", fieldErrors: {}, message: CONFLICT_MESSAGE }
      : { kind: "stale", fieldErrors: {}, message: formError ?? "" };
  }
  if (context === "save" && failure.code === "PROJECT_NOT_PUBLISHABLE") {
    return {
      kind: "validation",
      fieldErrors,
      message:
        "Este proyecto ya está publicado y no puede quedar incompleto. Completa los campos marcados.",
    };
  }
  const isValidation =
    failure.code === "PROJECT_NOT_PUBLISHABLE" || failure.code === "VALIDATION_FAILED";
  return { kind: isValidation ? "validation" : "error", fieldErrors, message: formError ?? "" };
}

export { summarizeFieldErrors, classifyProjectFailure, CONFLICT_MESSAGE };
export type { ErrorSummaryItem, ProjectFailure, FailureKind };
