import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { AppCocina } from "@/modulos/cocina/app";
import { haySesion, leerCon } from "@/modulos/cocina/sesion";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: { absolute: "Cocina" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PantallaCocina() {
  const [n, { token, renovable }] = await Promise.all([obtenerNegocioActual(), haySesion()]);
  if (!capacidades(n.version).pedidos) notFound();
  const leido = token ? await leerCon(token).catch(() => null) : null;
  return <div className="personal"><AppCocina negocio={n.nombre} dentro={!!token || renovable} inicial={leido?.ok ? leido.estado : null} /></div>;
}
