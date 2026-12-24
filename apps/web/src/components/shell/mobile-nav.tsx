"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface MobileNavValue {
  open: boolean;
  openNav: () => void;
  closeNav: () => void;
}

const MobileNavContext = createContext<MobileNavValue | null>(null);

function MobileNavProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openNav = useCallback(() => setOpen(true), []);
  const closeNav = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ open, openNav, closeNav }), [open, openNav, closeNav]);
  return <MobileNavContext.Provider value={value}>{children}</MobileNavContext.Provider>;
}

function useMobileNav(): MobileNavValue {
  const value = useContext(MobileNavContext);
  if (!value) throw new Error("useMobileNav debe usarse dentro de <MobileNavProvider>");
  return value;
}

export { MobileNavProvider, useMobileNav };
