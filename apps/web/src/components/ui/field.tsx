import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";
import { AlertIcon } from "./icons";

/**
 * Label + control + helper/error wiring. The control receives `id`, `aria-describedby` and
 * `aria-invalid` through the render prop, so every field announces its error the same way.
 */

/**
 * A screen with its own error summary (a live region that takes focus) wraps its fields in this, so
 * each message is announced once. The fields keep `aria-describedby`/`aria-invalid` either way.
 */
const AnnounceFieldErrors = createContext(true);

function SilentFieldErrors({ children }: { children: ReactNode }) {
  return <AnnounceFieldErrors.Provider value={false}>{children}</AnnounceFieldErrors.Provider>;
}

interface FieldRenderProps {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
}

interface FieldProps {
  label: string;
  error?: string | undefined;
  helper?: string | undefined;
  required?: boolean;
  className?: string;
  children: (props: FieldRenderProps) => ReactNode;
}

function Field({ label, error, helper, required, className, children }: FieldProps) {
  const id = useId();
  const announce = useContext(AnnounceFieldErrors);
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;
  const describedBy =
    [helper ? helperId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-lg font-medium text-ink">
        {label}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {helper && (
        <p id={helperId} className="text-base text-ink-muted">
          {helper}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role={announce ? "alert" : undefined}
          className="flex items-start gap-1.5 text-base text-danger"
        >
          <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL =
  "w-full rounded-lg border bg-surface px-3 text-lg text-ink placeholder:text-ink-muted/80 transition-colors focus-visible:border-brand focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60";

function controlClass(hasError: boolean): string {
  return cn(CONTROL, hasError ? "border-danger" : "border-line-strong");
}

interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  error?: string | undefined;
  helper?: string | undefined;
  fieldClassName?: string;
}

function TextInput({
  label,
  error,
  helper,
  fieldClassName,
  className,
  required,
  ...rest
}: TextInputProps) {
  return (
    <Field
      label={label}
      error={error}
      helper={helper}
      required={required}
      className={fieldClassName}
    >
      {(aria) => (
        <input
          {...aria}
          required={required}
          className={cn(controlClass(Boolean(error)), "h-11", className)}
          {...rest}
        />
      )}
    </Field>
  );
}

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  label: string;
  error?: string | undefined;
  helper?: string | undefined;
  fieldClassName?: string;
}

function TextArea({
  label,
  error,
  helper,
  fieldClassName,
  className,
  required,
  ...rest
}: TextAreaProps) {
  return (
    <Field
      label={label}
      error={error}
      helper={helper}
      required={required}
      className={fieldClassName}
    >
      {(aria) => (
        <textarea
          {...aria}
          required={required}
          className={cn(controlClass(Boolean(error)), "min-h-28 py-2", className)}
          {...rest}
        />
      )}
    </Field>
  );
}

export { Field, TextInput, TextArea, SilentFieldErrors, controlClass };
export type { FieldRenderProps };
