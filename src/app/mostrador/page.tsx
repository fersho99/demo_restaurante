import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { capacidades } from "@/config/versiones";
import { AppMostrador } from "@/modulos/mostrador/app";
import { haySesion, leerCon } from "@/modulos/mostrador/sesion";
import { obtenerHorarios, obtenerNegocioActual } from "@/modulos/sucursal/consultas";

export const metadata: Metadata = { title: { absolute: "Mostrador" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PantallaMostrador() {
  const [n, horarios, { token, renovable }] = await Promise.all([obtenerNegocioActual(), obtenerHorarios(), haySesion()]);
  if (!capacidades(n.version).mesas) notFound();
  const leido = token ? await leerCon(token).catch(() => null) : null;
  const local = { negocio: n.nombre, zonas: n.zonas_reserva ?? [], zonaHoraria: n.zona_horaria, horarios, cerrados: n.cerrados };
  return <div className="personal"><AppMostrador local={local} dentro={!!token || renovable} inicial={leido?.ok ? leido.estado : null} /></div>;
}
