"use client";

import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";

interface PopoverPosition {
  top: number;
  left: number;
  width: number;
  placement: "below" | "above";
}

const GAP = 4;

/**
 * Fixed position for a portal popover anchored to `anchorRef`: below when it fits, above when not,
 * recomputed on scroll and resize so it never drifts or leaves the screen.
 */
function usePopoverPosition(
  anchorRef: RefObject<HTMLElement | null>,
  open: boolean,
  height: number,
): PopoverPosition | null {
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  const compute = useCallback(() => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fitsBelow = rect.bottom + GAP + height <= window.innerHeight;
    const placement = fitsBelow || rect.top < height ? "below" : "above";
    setPosition({
      top: placement === "below" ? rect.bottom + GAP : Math.max(GAP, rect.top - GAP - height),
      left: Math.min(rect.left, Math.max(GAP, window.innerWidth - rect.width - GAP)),
      width: rect.width,
      placement,
    });
  }, [anchorRef, height]);

  useLayoutEffect(() => {
    if (open) compute();
  }, [open, compute]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", compute);
    window.addEventListener("scroll", compute, true);
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("scroll", compute, true);
    };
  }, [open, compute]);

  return open ? position : null;
}

export { usePopoverPosition };
export type { PopoverPosition };
