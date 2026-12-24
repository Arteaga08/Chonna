import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

function PanelNotFound() {
  return (
    <EmptyState
      title="No encontramos lo que buscas"
      description="Puede que ya no exista o que el enlace esté incompleto."
      action={
        <Link href="/admin/leads" className="text-lg text-brand underline underline-offset-4">
          Ir a prospectos
        </Link>
      }
    />
  );
}

export default PanelNotFound;
