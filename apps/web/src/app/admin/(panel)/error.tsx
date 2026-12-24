"use client";

import { AlertIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Never prints error.message: it may carry server internals. */
function PanelError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={<AlertIcon width={32} height={32} />}
      title="Algo no salió como esperábamos"
      description="No pudimos cargar esta pantalla. Intenta de nuevo; si sigue igual, avísale a soporte."
      action={<Button onClick={reset}>Intentar de nuevo</Button>}
    />
  );
}

export default PanelError;
