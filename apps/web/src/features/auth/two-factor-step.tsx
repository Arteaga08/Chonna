"use client";

import type { AuthSessionResponse } from "@chonna/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client/api";
import { CodeField } from "./code-field";
import { describeStepFailure } from "./login-machine";

interface TwoFactorStepProps {
  onSucceeded: () => void;
  onRestart: (notice: string) => void;
}

function TwoFactorStep({ onSucceeded, onRestart }: TwoFactorStepProps) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFormError(undefined);
    setFieldErrors({});
    const result = await apiRequest<AuthSessionResponse>("/auth/2fa/verify", {
      method: "POST",
      json: { code },
    });
    if (result.ok) {
      onSucceeded();
      return;
    }
    setLoading(false);
    const failure = describeStepFailure(result);
    if (failure.restart) {
      onRestart(failure.formError ?? "Vuelve a empezar.");
      return;
    }
    setCode("");
    setFieldErrors(failure.fieldErrors);
    setFormError(failure.formError);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <CodeField value={code} onChange={setCode} error={fieldErrors.code} />
      {formError && (
        <p role="alert" className="text-base text-danger">
          {formError}
        </p>
      )}
      <Button type="submit" loading={loading} disabled={code.length !== 6}>
        Entrar
      </Button>
    </form>
  );
}

export { TwoFactorStep };
