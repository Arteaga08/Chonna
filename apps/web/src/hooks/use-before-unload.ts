import { useEffect } from "react";

/** Asks the browser to confirm leaving the page while `active` (an upload is running). */
function useBeforeUnload(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}

export { useBeforeUnload };
