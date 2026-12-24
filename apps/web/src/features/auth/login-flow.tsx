"use client";

import { useRouter } from "next/navigation";
import { useCallback, useReducer } from "react";
import { Logo } from "@/components/shell/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { CredentialsStep } from "./credentials-step";
import { EnrollStep } from "./enroll-step";
import { initialLoginState, loginReducer } from "./login-machine";
import { TwoFactorStep } from "./two-factor-step";
import { useSilentResume } from "./use-silent-resume";

interface LoginFlowProps {
  /** Already sanitized on the server (safeNextPath). */
  next: string;
  /** True when the visitor was sent here from a protected page: a silent refresh is tried first. */
  resume: boolean;
}

const TITLES = {
  credentials: { title: "Entra al panel", hint: "Usa la cuenta que te dio el equipo de Chonna." },
  twoFactor: {
    title: "Verificación en dos pasos",
    hint: "Escribe el código de tu app de autenticación.",
  },
  enroll: {
    title: "Activa la verificación en dos pasos",
    hint: "Es obligatoria para entrar al panel. Solo se hace una vez.",
  },
} as const;

function LoginFlow({ next, resume }: LoginFlowProps) {
  const router = useRouter();
  const [state, dispatch] = useReducer(loginReducer, initialLoginState);
  const checking = useSilentResume(resume ? next : undefined);

  const onSignedIn = useCallback(() => {
    router.replace(next);
    router.refresh();
  }, [router, next]);
  const onRestart = useCallback((notice: string) => dispatch({ type: "restart", notice }), []);

  const copy = TITLES[state.step];
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="animate-enter w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <Logo className="mb-6 block" />
        {checking ? (
          <div role="status" aria-label="Comprobando tu sesión" className="flex flex-col gap-3">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : (
          <>
            <h1 className="font-display text-2xl text-ink">{copy.title}</h1>
            <p className="mb-5 mt-1 text-lg text-ink-muted">{copy.hint}</p>
            {state.step === "credentials" && (
              <CredentialsStep
                notice={state.notice}
                onSucceeded={(step) => dispatch({ type: "login-succeeded", next: step })}
              />
            )}
            {state.step === "twoFactor" && (
              <TwoFactorStep onSucceeded={onSignedIn} onRestart={onRestart} />
            )}
            {state.step === "enroll" && (
              <EnrollStep onSucceeded={onSignedIn} onRestart={onRestart} />
            )}
          </>
        )}
      </div>
    </main>
  );
}

export { LoginFlow };
