import { cn } from "@/lib/cn";

/**
 * Wordmark placeholder until the SVG lands in public/brand/. Everything that shows the logo goes
 * through this component, so swapping in the real file is a one-place change.
 */
function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-display inline-flex items-baseline text-3xl leading-none text-brand",
        className,
      )}
      aria-label="Chonna"
    >
      chonna
      <span className="text-accent" aria-hidden="true">
        .
      </span>
    </span>
  );
}

export { Logo };
