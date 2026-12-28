import "server-only";
import { clienteServicio } from "@/lib/supabase";
import type { LugaresDelDia } from "./horas";

const enCurso = new Map<string, Promise<LugaresDelDia>>();

/** Las visitas simultáneas que miran el mismo día comparten una sola consulta. */
export function obtenerLugares(fecha: string) {
  let consulta = enCurso.get(fecha);
  if (!consulta) enCurso.set(fecha, (consulta = leer(fecha).finally(() => enCurso.delete(fecha))));
  return consulta;
}

async function leer(fecha: string): Promise<LugaresDelDia> {
  const { data, error } = await clienteServicio().rpc("horas_reserva", { p_fecha: fecha });
  // Falta mientras no se aplique la migración de mesas y asientos: se ofrece todo y la base revisa al guardar.
  if (error?.code === "PGRST202") return { maximo: null, lugares: {} };
  if (error) throw new Error(`No se pudieron leer los lugares: ${error.message}`);
  return data;
}
