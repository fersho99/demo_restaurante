import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { obtenerMenuActual } from "@/modulos/menu/consultas";
import { AppMesero } from "@/modulos/mesero/app";
import { haySesion, leerCon } from "@/modulos/mesero/sesion";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: { absolute: "Mesas" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PantallaMesero() {
  const [n, { token, renovable }, menu] = await Promise.all([obtenerNegocioActual(), haySesion(), obtenerMenuActual()]);
  if (!capacidades(n.version).mesas) notFound();
  const leido = token ? await leerCon(token).catch(() => null) : null;
  const productos = menu.map(({ id, nombre, disponible, precio, categoria_nombre }) => ({ id, nombre, disponible, precio, categoria_nombre }));
  return <div className="personal"><AppMesero negocio={n.nombre} dentro={!!token || renovable} inicial={leido?.ok ? leido.estado : null} productos={productos} /></div>;
}
