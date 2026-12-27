import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Brainstorm Connected — Mapa Dinámico de Ideas",
  description:
    "Conecta ideas, mecánicas y conceptos en un espacio híbrido de grafo orgánico y lienzo conceptual con análisis de impacto.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className="font-sans antialiased selection:bg-violet-500/30 selection:text-violet-100">
        {children}
      </body>
    </html>
  );
}
