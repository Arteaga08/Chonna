import type { Metadata, Viewport } from "next";
import "./globals.css";

const metadata: Metadata = {
  title: "Chonna Estudio Creativo",
  description:
    "Agencia creativa de Durango: marketing, campañas UGC, branding, redes y desarrollo web.",
};

const viewport: Viewport = {
  themeColor: "#0b369a",
};

function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

export { metadata, viewport };
export default RootLayout;
