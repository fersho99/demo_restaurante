import { z } from "zod";
import { obtenerLugares } from "@/modulos/reservas/cupo";
import { sumarDias } from "@/modulos/reservas/horas";

export const dynamic = "force-dynamic";

/** Cuántas personas caben juntas en cada hora de un día. */
export async function GET(peticion: Request) {
  const fecha = z.iso.date().safeParse(new URL(peticion.url).searchParams.get("fecha"));
  const hoy = new Date().toISOString().slice(0, 10);
  if (!fecha.success || fecha.data < sumarDias(hoy, -1) || fecha.data > sumarDias(hoy, 91)) return Response.json({ error: "fecha_invalida" }, { status: 400 });
  try {
    return Response.json(await obtenerLugares(fecha.data), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "no_disponible" }, { status: 503 });
  }
}
