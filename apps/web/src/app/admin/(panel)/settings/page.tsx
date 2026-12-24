import type { AdminSettings } from "@chonna/shared";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ContactForm } from "@/features/settings/contact-form";
import { apiServer, requireOk } from "@/lib/server/api";

const metadata: Metadata = { title: "Ajustes" };

async function SettingsPage() {
  const { data } = await requireOk(await apiServer<AdminSettings>("/admin/settings"));
  return (
    <>
      <PageHeader
        title="Ajustes"
        subtitle="Datos de contacto que se muestran en el sitio público."
      />
      <ContactForm initial={data.contact} />
    </>
  );
}

export { metadata };
export default SettingsPage;
