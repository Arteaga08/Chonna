"use client";

import type { PublicUser } from "@chonna/shared";
import { MenuIcon } from "@/components/ui/icons";
import { Logo } from "./logo";
import { useMobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";

function TopBar({ user }: { user: PublicUser }) {
  const { openNav } = useMobileNav();
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4">
      <div className="flex items-center gap-2 lg:hidden">
        <button
          type="button"
          aria-label="Abrir menú"
          onClick={openNav}
          className="grid size-11 place-items-center rounded-lg hover:bg-surface-raised"
        >
          <MenuIcon width={22} height={22} />
        </button>
        <Logo className="text-2xl" />
      </div>
      <div className="ml-auto">
        <UserMenu user={user} />
      </div>
    </header>
  );
}

export { TopBar };
