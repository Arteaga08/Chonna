import { useCallback, useEffect, useRef, type RefObject } from "react";

/**
 * When a row is removed the focused button disappears and focus would fall to the body. Call the
 * returned `markRemoved(index)` just before removing; once the list has shrunk (`count` changes)
 * focus moves to the remove button that took that position, or to the fallback (the add button).
 */
function useFocusAfterRemove(
  containerRef: RefObject<HTMLElement | null>,
  removeSelector: string,
  fallbackSelector: string,
  count: number,
): (index: number) => void {
  const pending = useRef<number | null>(null);

  useEffect(() => {
    if (pending.current === null) return;
    const index = pending.current;
    pending.current = null;
    const container = containerRef.current;
    if (!container) return;
    const next = container.querySelectorAll<HTMLElement>(removeSelector)[index];
    (next ?? container.querySelector<HTMLElement>(fallbackSelector))?.focus();
  }, [count, containerRef, removeSelector, fallbackSelector]);

  return useCallback((index: number) => {
    pending.current = index;
  }, []);
}

export { useFocusAfterRemove };
