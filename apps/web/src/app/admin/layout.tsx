import type { Metadata } from "next";
import { Lemon, Yanone_Kaffeesatz } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";

const yanone = Yanone_Kaffeesatz({
  subsets: ["latin"],
  variable: "--font-yanone",
  display: "swap",
});
const lemon = Lemon({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-lemon",
  display: "swap",
});

const metadata: Metadata = {
  title: { default: "Panel de Chonna", template: "%s · Panel de Chonna" },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${yanone.variable} ${lemon.variable} font-sans min-h-dvh bg-paper text-[1.1rem] text-ink`}
    >
      <ToastProvider>{children}</ToastProvider>
    </div>
  );
}

export { metadata };
export default AdminRootLayout;
