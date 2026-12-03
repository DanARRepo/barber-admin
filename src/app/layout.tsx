import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cabelleros - Sistema de Gestión de Barbería",
  description: "Plataforma modular para control de barberos, servicios y ganancias",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
