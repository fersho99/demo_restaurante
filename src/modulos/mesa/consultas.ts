import "server-only";
import { clienteServicio } from "@/lib/supabase";
import { type EstadoMesa, esCodigo, type Wifi } from "./datos";

/** `PGRST202`: la base todavía no tiene la migración de mesas. Se responde igual que con un código que no existe. */
const SIN_MESA = ["mesa_invalida", "version_sin_mesas"];
const noExiste = (e: { code?: string; message: string }) => SIN_MESA.includes(e.message) || e.code === "PGRST202" || e.code === "42883";

export async function leerMesa(codigo: string, llave: string | null): Promise<EstadoMesa | null> {
  if (!esCodigo(codigo)) return null;
  const { data, error } = await clienteServicio().rpc("mesa_estado", { p_codigo: codigo, p_llave: llave });
  if (!error) return data;
  if (noExiste(error)) return null;
  throw new Error(`No se pudo leer la mesa: ${error.message}`);
}

export async function leerWifi(codigo: string): Promise<Wifi> {
  if (!esCodigo(codigo)) return null;
  const { data, error } = await clienteServicio().rpc("mesa_wifi", { p_codigo: codigo });
  // Sin Wi-Fi la página sigue sirviendo: solo se oculta el botón.
  if (error && !noExiste(error)) console.error("mesa_wifi", error.code, error.message);
  return data ?? null;
}
