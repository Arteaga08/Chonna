"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { cn } from "@/lib/cn";
import {
  ActivityIcon,
  BriefcaseIcon,
  CloseIcon,
  InboxIcon,
  LayersIcon,
  SettingsIcon,
} from "@/components/ui/icons";
import { Logo } from "./logo";
import { GuardedLink } from "./navigation-guard";
import { useMobileNav } from "./mobile-nav";
import { NAV_GROUPS, type NavItem } from "./nav-items";

const ICONS = {
  leads: InboxIcon,
  projects: BriefcaseIcon,
  services: LayersIcon,
  settings: SettingsIcon,
  activity: ActivityIcon,
} as const;

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const isActive = (item: NavItem) =>
    pathname === item.href || pathname.startsWith(`${item.href}/`);
  return (
    <nav aria-label="Principal" className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="mb-1 px-3 text-base uppercase tracking-wider text-ink-muted">
            {group.title}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item);
              return (
                <li key={item.href}>
                  <GuardedLink
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-lg border-l-2 px-3 text-lg transition-colors",
                      active
                        ? "border-brand bg-brand-soft font-medium text-brand-strong"
                        : "border-transparent text-ink hover:bg-surface-raised",
                    )}
                  >
                    <Icon width={20} height={20} />
                    {item.label}
                  </GuardedLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Fixed column from lg; below that it is a drawer controlled by MobileNavContext. */
function Sidebar() {
  const { open, closeNav } = useMobileNav();
  const pathname = usePathname();
  const drawerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(drawerRef, open);

  useEffect(() => {
    closeNav();
  }, [pathname, closeNav]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeNav();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, closeNav]);

  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r border-line bg-surface px-3 py-5 lg:flex">
        <Logo className="px-3" />
        <NavLinks />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={closeNav} aria-hidden="true" />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menú de navegación"
            tabIndex={-1}
            className="animate-slide-in relative flex h-full w-72 max-w-[85vw] flex-col gap-6 bg-surface px-3 py-5 shadow-xl"
          >
            <div className="flex items-center justify-between px-3">
              <Logo />
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={closeNav}
                className="rounded-lg p-2 text-danger hover:bg-danger-soft"
              >
                <CloseIcon width={22} height={22} />
              </button>
            </div>
            <NavLinks onNavigate={closeNav} />
          </div>
        </div>
      )}
    </>
  );
}

export { Sidebar };
