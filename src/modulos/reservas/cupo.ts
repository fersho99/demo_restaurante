import "server-only";
import { clienteServicio } from "@/lib/supabase";
import type { HoraConCupo } from "./horas";

let enCurso: Promise<HoraConCupo[]> | undefined;

/** Las visitas simultáneas comparten una sola consulta. */
export function obtenerCupo() {
  return (enCurso ??= leer().finally(() => (enCurso = undefined)));
}

async function leer(): Promise<HoraConCupo[]> {
  const { data, error } = await clienteServicio().rpc("cupo_reservas");
  // Falta mientras no se aplique la migración del mostrador: no hay límite.
  if (error?.code === "PGRST202") return [];
  if (error) throw new Error(`No se pudo leer el cupo: ${error.message}`);
  return data;
}
