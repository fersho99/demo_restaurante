"use server";

import { huellaDeOrigen } from "@/lib/origen";
import { clienteServicio } from "@/lib/supabase";
import { type DatosReserva, esquemaReserva, falloReserva, type ResultadoReserva, sinLugar } from "./datos";

/** La base revisa horario, zona, fecha y límites antes de guardar. */
export async function enviarReserva(entrada: DatosReserva): Promise<ResultadoReserva> {
  const r = esquemaReserva.safeParse(entrada);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { ok: false, mensaje: "Revisa los datos marcados.", campos };
  }
  const { clave, aviso, pago, ...reserva } = r.data;
  if (pago?.respuesta === "rechazado") return falloReserva("pago_rechazado");
  const { data, error } = await clienteServicio().rpc("crear_reservacion", {
    datos: { ...reserva, clave_cliente: clave, acepta_aviso: aviso, pago: pago ? "simulado" : null, anticipo_visto: pago?.anticipo ?? null, origen: await huellaDeOrigen() },
  });
  if (error?.message === "anticipo_requerido")
    return { ok: false, mensaje: pago ? "El anticipo cambió. Revisa el nuevo total antes de pagar." : "", anticipo: Number(error.details) };
  if (error?.message === "sin_lugar") return sinLugar(Number(error.details));
  if (error) {
    // Sin datos del cliente en el registro.
    console.error("crear_reservacion", error.code, error.message);
    return falloReserva(error.message);
  }
  return { ok: true, reserva: { ...reserva, folio: data.folio, anticipo: data.anticipo ?? 0 } };
}
