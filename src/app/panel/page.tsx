import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { AppPanel } from "@/modulos/panel/app";
import { haySesion, leerCon } from "@/modulos/panel/sesion";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: { absolute: "Panel" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PantallaPanel() {
  const [n, { token, renovable }] = await Promise.all([obtenerNegocioActual(), haySesion()]);
  if (!capacidades(n.version).mesas) notFound();
  const leido = token ? await leerCon(token).catch(() => null) : null;
  return <div className="personal"><AppPanel negocio={n.nombre} dentro={!!token || renovable} inicial={leido?.ok ? leido.estado : null} /></div>;
}
