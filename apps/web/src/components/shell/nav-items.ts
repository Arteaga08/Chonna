/** Single source for the sidebar and the breadcrumbs. */

interface NavItem {
  href: string;
  label: string;
  icon: "leads" | "projects" | "services" | "settings" | "activity";
}

interface NavGroup {
  title: string;
  items: readonly NavItem[];
}

const NAV_GROUPS: readonly NavGroup[] = [
  { title: "Prospectos", items: [{ href: "/admin/leads", label: "Prospectos", icon: "leads" }] },
  {
    title: "Contenido",
    items: [
      { href: "/admin/projects", label: "Proyectos", icon: "projects" },
      { href: "/admin/services", label: "Servicios", icon: "services" },
    ],
  },
  {
    title: "Sistema",
    items: [
      { href: "/admin/settings", label: "Ajustes", icon: "settings" },
      { href: "/admin/activity", label: "Actividad", icon: "activity" },
    ],
  },
];

const SEGMENT_LABELS: Record<string, string> = {
  admin: "Panel",
  leads: "Prospectos",
  projects: "Proyectos",
  services: "Servicios",
  settings: "Ajustes",
  activity: "Actividad",
  new: "Nuevo",
};

const OBJECT_ID = /^[a-f\d]{24}$/i;

interface Crumb {
  label: string;
  href: string;
}

/** Breadcrumbs from the pathname; a Mongo id becomes "Detalle" (it is not a human label). */
function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Crumb[] = [];
  segments.forEach((segment, index) => {
    if (index === 0 && segment === "admin") return;
    const label = OBJECT_ID.test(segment) ? "Detalle" : (SEGMENT_LABELS[segment] ?? segment);
    crumbs.push({ label, href: `/${segments.slice(0, index + 1).join("/")}` });
  });
  return crumbs;
}

export { NAV_GROUPS, buildCrumbs };
export type { NavItem, NavGroup, Crumb };
