import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { SpinnerIcon } from "./icons";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "link";
type ButtonSize = "sm" | "md";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand text-cream hover:bg-brand-strong",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-surface-raised",
  ghost: "bg-transparent text-ink hover:bg-surface-raised",
  // Cancel, close and delete use the danger tone (PROJECT_GUIDELINES §10).
  danger: "bg-danger text-white hover:brightness-90",
  link: "bg-transparent text-brand underline underline-offset-4 hover:text-brand-strong px-0",
};
const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-base",
  md: "h-11 px-4 text-lg",
};

function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-[background-color,transform,filter] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100",
        VARIANTS[variant],
        variant !== "link" && SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading && <SpinnerIcon width={18} height={18} />}
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonProps, "children"> {
  label: string;
  children: React.ReactNode;
}

/** Icon-only button: the label is mandatory (accessible name and tooltip). */
function IconButton({ label, children, variant = "ghost", className, ...rest }: IconButtonProps) {
  return (
    <Button
      variant={variant}
      aria-label={label}
      title={label}
      className={cn("size-10 shrink-0 p-0", className)}
      {...rest}
    >
      {children}
    </Button>
  );
}

export { Button, IconButton };
export type { ButtonProps, ButtonVariant };
