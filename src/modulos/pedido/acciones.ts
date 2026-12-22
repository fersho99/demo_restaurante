"use server";

import { huellaDeOrigen } from "@/lib/origen";
import { clienteServicio } from "@/lib/supabase";
import { type DatosPedido, esquemaPedido, fallo, type Resultado } from "./datos";

/** Los precios nunca vienen de aquí: la base los calcula y rechaza el pedido si el total visto no coincide. */
export async function enviarPedido(entrada: DatosPedido): Promise<Resultado> {
  const r = esquemaPedido.safeParse(entrada);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { ok: false, codigo: "datos_invalidos", mensaje: "Revisa los datos marcados.", campos };
  }
  const d = r.data;
  const { data, error } = await clienteServicio().rpc("crear_pedido", {
    datos: {
      origen: await huellaDeOrigen(),
      clave_cliente: d.clave,
      tipo_entrega: d.tipo,
      mesa: d.tipo === "mesa" ? d.mesa : null,
      nombre: d.nombre,
      telefono: d.telefono,
      direccion: d.direccion,
      notas: d.notas,
      acepta_aviso: d.aviso,
      total_visto: d.total,
      partidas: d.partidas.map((p) => ({ platillo_id: p.id, cantidad: p.cantidad, notas: p.notas })),
    },
  });
  if (error) {
    // Sin datos del cliente en el registro.
    console.error("crear_pedido", error.code, error.message);
    return fallo(error.message);
  }
  return { ok: true, token: data.token };
}
