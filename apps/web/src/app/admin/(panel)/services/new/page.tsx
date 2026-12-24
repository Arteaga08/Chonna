import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ServiceForm } from "@/features/services/service-form";

const metadata: Metadata = { title: "Nuevo servicio" };

function NewServicePage() {
  return (
    <>
      <PageHeader title="Nuevo servicio" />
      <ServiceForm />
    </>
  );
}

export { metadata };
export default NewServicePage;
