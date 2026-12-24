import { redirect } from "next/navigation";

/** The panel has no home screen yet: the inbox is the day-to-day entry point. */
function PanelHome(): never {
  redirect("/admin/leads");
}

export default PanelHome;
