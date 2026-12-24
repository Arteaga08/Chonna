"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/**
 * Keeps the panel from dropping unsaved work when the person follows a sidebar or breadcrumb link.
 * A screen with unsaved changes reports it through `useReportDirty`; every `GuardedLink` then asks
 * «¿Salir sin guardar?» before navigating. Closing the tab is covered separately by `useBeforeUnload`.
 */

interface NavigationGuardValue {
  setDirty: (dirty: boolean) => void;
  /** Returns true when it took over the navigation (the dialog is now open). */
  requestNavigation: (href: string) => boolean;
}

/** Outside a provider (tests, isolated screens) links simply navigate. */
const NO_GUARD: NavigationGuardValue = {
  setDirty: () => undefined,
  requestNavigation: () => false,
};

const NavigationGuardContext = createContext<NavigationGuardValue>(NO_GUARD);

function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const dirtyRef = useRef(false);
  const [pending, setPending] = useState<string | null>(null);

  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);
  const requestNavigation = useCallback((href: string) => {
    if (!dirtyRef.current) return false;
    setPending(href);
    return true;
  }, []);
  const value = useMemo(() => ({ setDirty, requestNavigation }), [setDirty, requestNavigation]);

  function confirmLeave() {
    const href = pending;
    dirtyRef.current = false;
    setPending(null);
    if (href) router.push(href);
  }

  return (
    <NavigationGuardContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        title="¿Salir sin guardar?"
        description="Los cambios que no guardaste se perderán."
        confirmLabel="Salir sin guardar"
        onConfirm={confirmLeave}
        onCancel={() => setPending(null)}
      />
    </NavigationGuardContext.Provider>
  );
}

/** Declares that the current screen has unsaved changes; clears itself when the screen goes away. */
function useReportDirty(dirty: boolean): void {
  const { setDirty } = useContext(NavigationGuardContext);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
}

function isPlainLeftClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function GuardedLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const { requestNavigation } = useContext(NavigationGuardContext);
  return (
    <Link
      href={href}
      {...rest}
      onClick={(event) => {
        // When the guard takes over, the caller's onClick (e.g. closing the mobile drawer) waits:
        // the drawer closes by itself once the route really changes.
        if (isPlainLeftClick(event) && requestNavigation(href)) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    />
  );
}

export { NavigationGuardProvider, GuardedLink, useReportDirty };
