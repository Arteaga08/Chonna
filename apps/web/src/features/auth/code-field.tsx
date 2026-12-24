"use client";

import { TextInput } from "@/components/ui/field";

interface CodeFieldProps {
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
}

/** Six-digit TOTP code: numeric keypad on phones, one-time-code autofill, digits only. */
function CodeField({ value, onChange, error }: CodeFieldProps) {
  return (
    <TextInput
      label="Código de verificación"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      placeholder="482 913"
      helper="Los 6 dígitos que muestra tu app de autenticación."
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
      error={error}
      className="font-mono text-2xl tracking-[0.3em]"
      required
    />
  );
}

export { CodeField };
