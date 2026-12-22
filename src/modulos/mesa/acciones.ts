"use server";

import type { z } from "zod";
import { clienteServicio } from "@/lib/supabase";
import { leerMesa } from "./consultas";
import { type DatosCobro, type DatosComanda, esCodigo, esquemaCobro, esquemaComanda, esquemaNombre, esquemaReservacion, type Fallo, fallo, type Motivo, MOTIVOS, type Resultado } from "./datos";
import { guardarLlave, leerLlave, olvidarLlave } from "./llave";

function invalido(error: z.ZodError, campo?: string): Fallo {
  const campos: Record<string, string> = {};
  for (const i of error.issues) campos[campo ?? String(i.path[0])] ??= i.message;
  return { ok: false, codigo: "datos_invalidos", mensaje: "Revisa los datos marcados.", campos };
}

/** Llama a la base y devuelve la mesa como quedó. Si la lectura falla, lo hecho ya cuenta: la página vuelve a consultar sola. */
async function ejecutar(codigo: string, funcion: string, args: object, llave: string | null): Promise<Resultado> {
  if (!esCodigo(codigo)) return fallo("mesa_invalida");
  const { data, error } = await clienteServicio().rpc(funcion, { p_codigo: codigo, ...args });
  const falla = error?.message ?? (data as { error?: string } | null)?.error;
  if (falla) {
    // Sin datos del cliente en el registro.
    if (error) console.error(funcion, error.code, error.message);
    return fallo(falla, error?.details);
  }
  return { ok: true, estado: (await leerMesa(codigo, llave).catch(() => null)) ?? undefined };
}

export async function avisarLlegada(codigo: string): Promise<Resultado> {
  return ejecutar(codigo, "mesa_avisar", { p_tipo: "abrir" }, await leerLlave());
}

export async function pedirAyuda(codigo: string, motivo: Motivo): Promise<Resultado> {
  if (!Object.hasOwn(MOTIVOS, motivo)) return fallo("datos_invalidos");
  const llave = await leerLlave();
  return ejecutar(codigo, "mesa_avisar", { p_tipo: "ayuda", p_motivo: motivo, p_llave: llave }, llave);
}

/** La llave la crea el celular: si la respuesta se pierde, reintentar con la misma no agrega a la persona dos veces. */
export async function unirse(codigo: string, llave: string, nombre: string): Promise<Resultado> {
  const n = esquemaNombre.safeParse(nombre);
  if (!n.success) return invalido(n.error, "nombre");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(llave)) return fallo("datos_invalidos");
  const r = await ejecutar(codigo, "mesa_unirse", { p_llave: llave, p_nombre: n.data }, llave);
  if (r.ok) await guardarLlave(codigo, llave);
  return r;
}

/** Los precios nunca vienen de aquí: la base los calcula y rechaza el pedido si el total visto no coincide. */
export async function enviarComanda(codigo: string, entrada: DatosComanda): Promise<Resultado> {
  const r = esquemaComanda.safeParse(entrada);
  if (!r.success) return fallo("datos_invalidos");
  const llave = await leerLlave();
  if (!llave) return fallo("no_unido");
  const datos = {
    clave_cliente: r.data.clave,
    total_visto: r.data.total,
    partidas: r.data.partidas.map((p) => ({ platillo_id: p.id, cantidad: p.cantidad, notas: p.notas, compartida: p.compartida })),
  };
  return ejecutar(codigo, "mesa_pedir", { p_llave: llave, datos }, llave);
}

export async function usarReservacion(codigo: string, entrada: z.input<typeof esquemaReservacion>): Promise<Resultado> {
  const r = esquemaReservacion.safeParse(entrada);
  if (!r.success) return invalido(r.error);
  const llave = await leerLlave();
  if (!llave) return fallo("no_unido");
  return ejecutar(codigo, "mesa_usar_reservacion", { p_llave: llave, p_folio: Number(r.data.folio), p_telefono: r.data.telefono }, llave);
}

export async function pedirCuenta(codigo: string, entrada: DatosCobro): Promise<Resultado> {
  const r = esquemaCobro.safeParse(entrada);
  if (!r.success) return invalido(r.error);
  const llave = await leerLlave();
  if (!llave) return fallo("no_unido");
  const d = r.data;
  return ejecutar(codigo, "mesa_pedir_cuenta", {
    p_llave: llave,
    p_forma: d.forma,
    p_alcance: d.alcance,
    p_partes: d.alcance === "iguales" ? d.partes : null,
    p_paga_con: d.forma === "efectivo" ? d.pagaCon : null,
  }, llave);
}

export async function cancelarCobro(codigo: string): Promise<Resultado> {
  const llave = await leerLlave();
  if (!llave) return fallo("no_unido");
  return ejecutar(codigo, "mesa_cancelar_cobro", { p_llave: llave }, llave);
}

/** Después de cerrar la cuenta, para empezar otra visita con el mismo celular. */
export async function salir(codigo: string): Promise<Resultado> {
  if (!esCodigo(codigo)) return fallo("mesa_invalida");
  await olvidarLlave(codigo);
  return { ok: true, estado: (await leerMesa(codigo, null).catch(() => null)) ?? undefined };
}
