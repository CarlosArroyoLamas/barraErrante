import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "barra errante — próximamente",
  description: "una barra que va donde tú vayas. próximamente.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
