import type { Metadata } from "next";
import { LoginFlow } from "@/features/auth/login-flow";
import { safeNextPath } from "@/lib/safe-next";

const metadata: Metadata = { title: "Entrar" };

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  const raw = Array.isArray(next) ? next[0] : next;
  return <LoginFlow next={safeNextPath(raw)} resume={raw !== undefined} />;
}

export { metadata };
export default LoginPage;
