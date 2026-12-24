"use client";

import type { LoginResponse } from "@chonna/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { apiRequest } from "@/lib/client/api";
import { describeStepFailure } from "./login-machine";

interface CredentialsStepProps {
  notice: string | undefined;
  onSucceeded: (next: LoginResponse["next"]) => void;
}

function CredentialsStep({ notice, onSucceeded }: CredentialsStepProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setFormError(undefined);
    setFieldErrors({});
    const result = await apiRequest<LoginResponse>("/auth/login", {
      method: "POST",
      json: { email, password },
    });
    setLoading(false);
    if (result.ok) {
      onSucceeded(result.data.next);
      return;
    }
    const failure = describeStepFailure(result);
    setFieldErrors(failure.fieldErrors);
    setFormError(failure.formError);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {notice && (
        <p role="status" className="rounded-lg bg-warning-soft px-3 py-2 text-base text-warning">
          {notice}
        </p>
      )}
      <TextInput
        label="Correo"
        type="email"
        name="email"
        autoComplete="username"
        placeholder="ana.lopez@chonna.mx"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
        required
      />
      <TextInput
        label="Contraseña"
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="Tu contraseña de 12 caracteres o más"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
        required
      />
      {formError && (
        <p role="alert" className="text-base text-danger">
          {formError}
        </p>
      )}
      <Button type="submit" loading={loading}>
        Continuar
      </Button>
    </form>
  );
}

export { CredentialsStep };
