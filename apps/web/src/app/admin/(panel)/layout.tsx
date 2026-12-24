import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { MobileNavProvider } from "@/components/shell/mobile-nav";
import { NavigationGuardProvider } from "@/components/shell/navigation-guard";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/top-bar";
import { requireSession } from "@/lib/server/session";

/** Every panel page passes through here: the session is checked against the API on each request. */
async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  return (
    <NavigationGuardProvider>
      <MobileNavProvider>
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-cream"
        >
          Saltar al contenido
        </a>
        <div className="flex h-dvh">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar user={user} />
            <main id="contenido" tabIndex={-1} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <Breadcrumbs />
              {children}
            </main>
          </div>
        </div>
      </MobileNavProvider>
    </NavigationGuardProvider>
  );
}

export default PanelLayout;
