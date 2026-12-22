import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { CSSProperties, ReactNode } from "react";
import { textoSobre } from "@/lib/formato";
import { obtenerNegocio } from "@/modulos/sucursal/consultas";
import "./globals.css";

const titulo = localFont({ src: "./fuentes/young-serif-latin-400-normal.woff2", variable: "--fuente-titulo", weight: "400", display: "swap", adjustFontFallback: "Times New Roman" });
const texto = localFont({ src: "./fuentes/hanken-grotesk-latin-wght-normal.woff2", variable: "--fuente-texto", weight: "100 900", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const n = await obtenerNegocio();
  const imagenes = n.portada_url ? [{ url: `/_next/image?url=${encodeURIComponent(n.portada_url)}&w=1200&q=70`, alt: n.portada_alt }] : [];
  return {
    metadataBase: new URL(process.env.SITIO_URL ?? "http://localhost:3000"),
    title: { default: `${n.nombre}, ${n.ciudad}`, template: `%s, ${n.nombre}` },
    description: n.descripcion,
    alternates: { canonical: "/" },
    openGraph: { type: "website", locale: "es_MX", siteName: n.nombre, title: n.nombre, description: n.descripcion, images: imagenes },
    robots: n.es_demo ? { index: false, follow: false } : undefined,
    formatDetection: { telephone: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await obtenerNegocio()).color_oscuro };
}

export default async function Raiz({ children }: { children: ReactNode }) {
  const n = await obtenerNegocio();
  const tema = { "--oscuro": n.color_oscuro, "--acento": n.color_acento, "--sobre-acento": textoSobre(n.color_acento, n.color_oscuro) } as CSSProperties;
  return (
    <html lang="es-MX" className={`${titulo.variable} ${texto.variable}`} style={tema}>
      <body>{children}</body>
    </html>
  );
}
