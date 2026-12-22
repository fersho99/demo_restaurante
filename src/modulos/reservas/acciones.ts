"use server";

import { huellaDeOrigen } from "@/lib/origen";
import { clienteServicio } from "@/lib/supabase";
import { type DatosReserva, esquemaReserva, falloReserva, type ResultadoReserva } from "./datos";

/** La base revisa horario, zona, fecha y límites antes de guardar. */
export async function enviarReserva(entrada: DatosReserva): Promise<ResultadoReserva> {
  const r = esquemaReserva.safeParse(entrada);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { ok: false, mensaje: "Revisa los datos marcados.", campos };
  }
  const { clave, aviso, ...reserva } = r.data;
  const { data, error } = await clienteServicio().rpc("crear_reservacion", {
    datos: { ...reserva, clave_cliente: clave, acepta_aviso: aviso, origen: await huellaDeOrigen() },
  });
  if (error) {
    // Sin datos del cliente en el registro.
    console.error("crear_reservacion", error.code, error.message);
    return falloReserva(error.message);
  }
  return { ok: true, reserva: { ...reserva, folio: data.folio } };
}
